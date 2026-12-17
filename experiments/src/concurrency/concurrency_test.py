"""Concurrency / load test for MXAI's REST endpoint.

This is a Layer-B test, not Layer-A: it hits an actual deployed HTTP
endpoint (Flask/gunicorn, auth, MinIO, MongoDB -- everything the earlier
benchmark deliberately stripped out), because that's the whole point here
-- concurrency behavior is a server/deployment property, not a property of
the SHAP/LIME computation itself. dalex, alibi-explain, and InterpretML
have no equivalent (they're plain library calls, not services), so this
is MXAI-only and reported as a standalone characteristic, not a four-way
comparison -- same "Layer-B, report separately" framing as the rest of
this benchmark.

At each concurrency level C, this fires --requests_per_level total
requests at the endpoint with at most C in flight at once (via an
asyncio.Semaphore), and measures:
  - throughput: successful requests / wall-clock time for that level
  - latency: median / p95 / p99 of successful requests
  - error rate: non-2xx responses + connection/timeout exceptions

Usage:
    python3 concurrency_test.py \
        --url http://localhost:5001/api/xai/explain \
        --payload_file request_body.json \
        --concurrency 1 5 10 25 50 \
        --requests_per_level 50 \
        --out concurrency_results.csv

    # with auth (premium/advanced endpoints):
    python3 concurrency_test.py \
        --url https://mxai.example.org/api/xai/explain \
        --payload_file request_body.json \
        --header "Authorization: Bearer <token>" \
        --concurrency 1 5 10 25 50 100 \
        --requests_per_level 50 \
        --out concurrency_results.csv
"""
import argparse
import asyncio
import csv
import json
import sys
import time

import aiohttp
import numpy as np


async def fire_one(session, method, url, payload, headers, timeout, sem, results):
    """Send one request under the semaphore and append its latency and status to results."""
    async with sem:
        t0 = time.perf_counter()
        try:
            async with session.request(
                method, url, json=payload, headers=headers,
                timeout=aiohttp.ClientTimeout(total=timeout),
            ) as resp:
                await resp.read()
                latency_s = time.perf_counter() - t0
                results.append({"latency_s": latency_s, "status": resp.status, "error": None})
        except TimeoutError:
            results.append({"latency_s": time.perf_counter() - t0, "status": None, "error": "timeout"})
        except Exception as e:
            results.append({"latency_s": time.perf_counter() - t0, "status": None, "error": f"{type(e).__name__}: {e}"})


async def run_level(method, url, payload, headers, concurrency, total_requests, timeout):
    """Run total_requests at the given concurrency level and return the results and wall time."""
    sem = asyncio.Semaphore(concurrency)
    results = []
    connector = aiohttp.TCPConnector(limit=0)
    async with aiohttp.ClientSession(connector=connector) as session:
        # one untimed warm-up request: absorbs connection setup / first-request
        # cold-start so it doesn't distort the timed level below
        await fire_one(session, method, url, payload, headers, timeout, asyncio.Semaphore(1), [])

        t_start = time.perf_counter()
        tasks = [
            asyncio.create_task(fire_one(session, method, url, payload, headers, timeout, sem, results))
            for _ in range(total_requests)
        ]
        await asyncio.gather(*tasks)
        wall_time_s = time.perf_counter() - t_start
    return results, wall_time_s


def summarize(results, wall_time_s, concurrency, total_requests):
    """Summarize one concurrency level: success rate, throughput and latency percentiles."""
    ok = [r for r in results if r["error"] is None and r["status"] and 200 <= r["status"] < 300]
    failed = [r for r in results if r not in ok]
    ok_latencies_ms = sorted(1000 * r["latency_s"] for r in ok)

    error_breakdown = {}
    for r in failed:
        key = r["error"] if r["error"] else f"http_{r['status']}"
        error_breakdown[key] = error_breakdown.get(key, 0) + 1

    return {
        "concurrency": concurrency,
        "total_requests": total_requests,
        "successful": len(ok),
        "failed": len(failed),
        "error_rate_pct": round(100 * len(failed) / total_requests, 2),
        "wall_time_s": round(wall_time_s, 3),
        "throughput_rps": round(len(ok) / wall_time_s, 2) if wall_time_s > 0 else 0.0,
        "latency_median_ms": round(float(np.median(ok_latencies_ms)), 2) if ok_latencies_ms else None,
        "latency_p95_ms": round(float(np.percentile(ok_latencies_ms, 95)), 2) if ok_latencies_ms else None,
        "latency_p99_ms": round(float(np.percentile(ok_latencies_ms, 99)), 2) if ok_latencies_ms else None,
        "latency_max_ms": round(max(ok_latencies_ms), 2) if ok_latencies_ms else None,
        "error_breakdown": json.dumps(error_breakdown) if error_breakdown else "",
    }


def parse_headers(header_args):
    """Convert 'Key: Value' command-line header strings into a dict."""
    headers = {}
    for h in header_args or []:
        if ":" not in h:
            raise ValueError(f"--header must be 'Name: Value', got: {h!r}")
        k, v = h.split(":", 1)
        headers[k.strip()] = v.strip()
    return headers


async def main_async(args):
    """Run every concurrency level from the CLI arguments and write the CSV."""
    if args.payload_file:
        with open(args.payload_file) as pf:
            payload = json.load(pf)
    else:
        payload = json.loads(args.payload) if args.payload else {}


    headers = parse_headers(args.header)

    rows = []
    for c in args.concurrency:
        print(f"[concurrency={c}] firing {args.requests_per_level} requests...", file=sys.stderr)
        results, wall_time_s = await run_level(
            args.method, args.url, payload, headers, c, args.requests_per_level, args.timeout,
        )
        row = summarize(results, wall_time_s, c, args.requests_per_level)
        rows.append(row)
        print(
            f"  throughput={row['throughput_rps']:.1f} req/s  "
            f"median={row['latency_median_ms']}ms  p95={row['latency_p95_ms']}ms  "
            f"errors={row['failed']}/{row['total_requests']} ({row['error_rate_pct']}%)",
            file=sys.stderr,
        )
        if row["error_rate_pct"] > 0:
            print(f"  error breakdown: {row['error_breakdown']}", file=sys.stderr)

    if rows:
        with open(args.out, "w", newline="") as f:
            writer = csv.DictWriter(f, fieldnames=list(rows[0].keys()))
            writer.writeheader()
            writer.writerows(rows)
        print(f"\nWrote {len(rows)} rows to {args.out}", file=sys.stderr)


def main():
    """Parse command-line arguments and run the concurrency test."""
    p = argparse.ArgumentParser()
    p.add_argument("--url", required=True, help="Full URL of the MXAI explain endpoint")
    p.add_argument("--method", default="POST")
    p.add_argument("--payload_file", default=None, help="JSON file with the request body to send on every call")
    p.add_argument("--payload", default=None, help="Inline JSON string instead of --payload_file")
    p.add_argument("--header", action="append", default=[], help="'Name: Value', repeatable (e.g. Authorization: Bearer ...)")
    p.add_argument("--concurrency", type=int, nargs="+", default=[1, 5, 10, 25, 50],
                    help="Concurrency levels to test, in order")
    p.add_argument("--requests_per_level", type=int, default=50,
                    help="Total requests fired at each concurrency level")
    p.add_argument("--timeout", type=float, default=60.0, help="Per-request timeout in seconds")
    p.add_argument("--out", default="concurrency_results.csv")
    args = p.parse_args()

    if not args.payload_file and not args.payload:
        print("Warning: no --payload_file/--payload given, sending an empty JSON body {}", file=sys.stderr)

    asyncio.run(main_async(args))


if __name__ == "__main__":
    main()
