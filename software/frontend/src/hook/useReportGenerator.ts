/**
 * useReportGenerator
 * Two usage patterns:
 *
 * A) Component-level (hook owns the ref):
 *   const { reportRef, generating, generateReport } = useReportGenerator({ title: '...' });
 *   <Box ref={reportRef}> ... </Box>
 *   <Button onClick={() => generateReport()}>Generate Report</Button>
 *
 * B) Dashboard-level (caller owns the ref, passes it in):
 *   const contentRef = useRef<HTMLDivElement>(null);
 *   const { generating, generateReport } = useReportGenerator({ externalRef: contentRef });
 *   <Box ref={contentRef}> ... </Box>
 *   onClick={() => generateReport({ Method: 'SHAP', Modality: 'Image' }, 'SHAP Image Report')
 *
 * Marking elements:
 *   data-report-hide="true"          -> hidden during capture, restored after
 *   data-report-placeholder="text"   -> replaced by a notice box in the PDF
 *   crossOrigin="anonymous" on img   -> prevents CORS taint
 */
import { useRef, useState, useCallback } from "react";
import html2canvas from "html2canvas";
import jsPDF from "jspdf";

export interface ReportMeta {
  [key: string]: string | undefined;
}

export interface UseReportGeneratorOptions {
  filename?: string;
  title?: string;
  meta?: ReportMeta;
  externalRef?: React.RefObject<HTMLDivElement>;
  pageFormat?: "a4" | "letter";
  onSuccess?: () => void;
  onError?: (err: Error) => void;
}

export interface UseReportGeneratorReturn {
  reportRef: React.RefObject<HTMLDivElement>;
  generating: boolean;
  generateReport: (
    runtimeMeta?: ReportMeta,
    runtimeTitle?: string,
  ) => Promise<void>;
}

const COVER_H = 28;
const MARGIN = 12;
const BRAND = "#1d4ed8";
const ACCENT = "#3b82f6";

export function useReportGenerator(
  options: UseReportGeneratorOptions = {},
): UseReportGeneratorReturn {
  const {
    filename = "xai-report",
    title = "XAI Explanation Report",
    meta = {},
    externalRef,
    pageFormat = "a4",
    onSuccess,
    onError,
  } = options;

  const internalRef = useRef<HTMLDivElement>(null);
  const reportRef = (externalRef ??
    internalRef) as React.RefObject<HTMLDivElement>;
  const [generating, setGenerating] = useState(false);

  const generateReport = useCallback(
    async (runtimeMeta?: ReportMeta, runtimeTitle?: string) => {
      const container = reportRef.current;
      if (!container) {
        console.warn("[useReportGenerator] ref not attached");
        return;
      }

      setGenerating(true);
      const finalTitle = runtimeTitle ?? title;
      const finalMeta = { ...meta, ...runtimeMeta };

      try {
        // ── 1. Hide elements marked data-report-hide ──────────────────
        const hiddenEls: { el: HTMLElement; prev: string }[] = [];
        container
          .querySelectorAll<HTMLElement>('[data-report-hide="true"]')
          .forEach((el) => {
            hiddenEls.push({ el, prev: el.style.display });
            el.style.display = "none";
          });

        // ── 2. Replace interactive placeholders ───────────────────────
        const notices: { wrapper: HTMLElement; notice: HTMLElement }[] = [];
        container
          .querySelectorAll<HTMLElement>("[data-report-placeholder]")
          .forEach((wrapper) => {
            const msg =
              wrapper.getAttribute("data-report-placeholder") ||
              "Interactive plot — open in browser";
            const notice = document.createElement("div");
            notice.style.cssText =
              "display:flex;align-items:center;justify-content:center;height:72px;border:2px dashed #cbd5e1;border-radius:10px;background:#f8fafc;font-size:12px;color:#64748b;font-family:sans-serif;font-style:italic;gap:8px;margin:4px 0";
            notice.innerHTML = `<span style="font-size:18px">&#128279;</span> ${msg}`;
            wrapper.parentNode?.insertBefore(notice, wrapper);
            wrapper.style.display = "none";
            notices.push({ wrapper, notice });
          });

        // ── 3. Force all MUI Collapse accordions open ─────────────────
        // Capture their current state so we can restore after PDF generation.
        const collapsedBodies: HTMLElement[] = [];
        container
          .querySelectorAll<HTMLElement>(".MuiCollapse-root")
          .forEach((el) => {
            const isHidden =
              el.classList.contains("MuiCollapse-hidden") ||
              el.style.height === "0px" ||
              el.style.height === "";
            if (isHidden) {
              collapsedBodies.push(el);
              el.style.height = "auto";
              el.style.overflow = "visible";
              el.style.visibility = "visible";
              el.style.minHeight = "";
            }
          });

        // Also flip aria-expanded on triggers so hover styles look correct
        const closedTriggers: HTMLElement[] = [];
        container
          .querySelectorAll<HTMLElement>('[aria-expanded="false"]')
          .forEach((el) => {
            closedTriggers.push(el);
            el.setAttribute("aria-expanded", "true");
          });

        // Wait for layout reflow + any CSS transitions
        await new Promise((r) => setTimeout(r, 250));

        // ── 4. Capture ────────────────────────────────────────────────
await (document as any).fonts?.ready;   // make sure Inter is loaded before measuring text

const canvas = await html2canvas(container, {
  scale: 2, useCORS: true, allowTaint: false,
  backgroundColor: '#ffffff', logging: false,
  ignoreElements: el => el.tagName === 'IFRAME' || (el as HTMLElement).dataset?.reportHide === 'true',
  // Normalise text metrics in the cloned DOM only (the live page is untouched).
  onclone: (clonedDoc) => {
    const style = clonedDoc.createElement('style');
    style.textContent = `
      * {
        letter-spacing: normal !important;
        word-spacing: normal !important;
        font-kerning: none !important;
        font-feature-settings: normal !important;
        font-variant-ligatures: none !important;
        font-optical-sizing: none !important;
        text-rendering: auto !important;
        -webkit-font-smoothing: auto !important;
      }`;
    clonedDoc.head.appendChild(style);
  },
});

        // ── 5. Restore accordion states ───────────────────────────────
        collapsedBodies.forEach((el) => {
          el.style.height = "0px";
          el.style.overflow = "hidden";
          el.style.visibility = "hidden";
          el.style.minHeight = "0px";
        });
        closedTriggers.forEach((el) => {
          el.setAttribute("aria-expanded", "false");
        });

        // ── 6. Restore hidden elements and placeholders ───────────────
        hiddenEls.forEach(({ el, prev }) => {
          el.style.display = prev;
        });
        notices.forEach(({ wrapper, notice }) => {
          wrapper.style.display = "";
          notice.parentNode?.removeChild(notice);
        });

        // ── 7. PDF setup ──────────────────────────────────────────────
        const pdf = new jsPDF({
          orientation: "portrait",
          unit: "mm",
          format: pageFormat,
        });
        const pageW = pdf.internal.pageSize.getWidth();
        const pageH = pdf.internal.pageSize.getHeight();
        const contentW = pageW - MARGIN * 2;

        // ── 8. Cover header ───────────────────────────────────────────
        pdf.setFillColor(BRAND);
        pdf.rect(0, 0, pageW, COVER_H, "F");
        pdf.setFillColor(ACCENT);
        pdf.rect(0, COVER_H - 1.5, pageW, 1.5, "F");
        pdf.setTextColor(255, 255, 255);
        pdf.setFontSize(7);
        pdf.setFont("helvetica", "bold");
        pdf.text("MXAI-FRESH \u00B7 EXPLAINABILITY REPORT", 12, 7);
        pdf.setFontSize(14);
        pdf.text(finalTitle, 12, 16);
        const entries = Object.entries(finalMeta).filter(([, v]) => v);
        pdf.setFontSize(7.5);
        pdf.setFont("helvetica", "normal");
        pdf.setTextColor(190, 210, 255);
        let x = 12;
        entries.forEach(([key, value], idx) => {
          const label = `${key.toUpperCase()}: ${value}`;
          pdf.text(label, x, 23);
          x += pdf.getTextWidth(label) + 6;
          if (idx < entries.length - 1) {
            pdf.setTextColor(120, 150, 210);
            pdf.text("\u00B7", x - 3.5, 23);
            pdf.setTextColor(190, 210, 255);
          }
        });

        // ── 9. Paginate content ───────────────────────────────────────
        const imgTotalMm = (canvas.height / canvas.width) * contentW;
        const firstH = pageH - MARGIN - COVER_H - 4;
        const otherH = pageH - MARGIN * 2;
        const pxPerMm = canvas.width / contentW;
        let remaining = imgTotalMm,
          srcY = 0,
          isFirst = true;

        while (remaining > 0.5) {
          const sliceHMm = isFirst ? firstH : otherH;
          const sliceHPx = Math.min(sliceHMm * pxPerMm, canvas.height - srcY);
          if (sliceHPx <= 0) break;

          const sl = document.createElement("canvas");
          sl.width = canvas.width;
          sl.height = Math.ceil(sliceHPx);
          sl.getContext("2d")!.drawImage(canvas, 0, -srcY);
          pdf.addImage(
            sl.toDataURL("image/png"),
            "PNG",
            MARGIN,
            isFirst ? COVER_H + 4 : MARGIN,
            contentW,
            sliceHPx / pxPerMm,
          );

          srcY += sliceHPx;
          remaining -= sliceHMm;
          if (remaining > 0.5) {
            pdf.addPage();
            isFirst = false;
          }
        }

        // ── 10. Page numbers ──────────────────────────────────────────
        const total: number = (pdf as any).internal.getNumberOfPages();
        for (let i = 1; i <= total; i++) {
          pdf.setPage(i);
          pdf.setFontSize(8);
          pdf.setTextColor(180, 180, 180);
          pdf.text(
            `${finalTitle} \u00B7 Page ${i} of ${total} \u00B7 ${new Date().toLocaleDateString()}`,
            pageW / 2,
            pageH - 5,
            { align: "center" },
          );
        }

        // ── 11. Save ──────────────────────────────────────────────────
        pdf.save(`${filename}-${new Date().toISOString().slice(0, 10)}.pdf`);
        onSuccess?.();
      } catch (err) {
        const error = err instanceof Error ? err : new Error(String(err));
        console.error("[useReportGenerator]", error);
        onError?.(error);
      } finally {
        setGenerating(false);
      }
    },
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [filename, title, JSON.stringify(meta), pageFormat, onSuccess, onError],
  );

  return { reportRef, generating, generateReport };
}
