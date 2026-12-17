import React, { useState, useEffect } from "react";
import { useDispatch, useSelector } from "react-redux";
import { toast, ToastContainer } from "react-toastify";
import "react-toastify/dist/ReactToastify.css";
import {
  Box,
  Typography,
  TextField,
  InputAdornment,
  Paper,
  Table,
  TableBody,
  TableCell,
  TableContainer,
  TableHead,
  TableRow,
  IconButton,
  Chip,
  Pagination,
  Tooltip,
  Dialog,
  DialogTitle,
  DialogContent,
  DialogActions,
  Button,
  LinearProgress,
  Stack,
} from "@mui/material";
import SearchIcon from "@mui/icons-material/Search";
import VisibilityIcon from "@mui/icons-material/Visibility";
import DeleteIcon from "@mui/icons-material/Delete";
import CancelIcon from "@mui/icons-material/Cancel";
import CloseIcon from "@mui/icons-material/Close";
import AddIcon from "@mui/icons-material/Add";
import DashboardIcon from "@mui/icons-material/Dashboard";
import { Explanation } from "../types/index";
import CreateExplanationDialog from "../modals/CreateExplanation";
import {
  fetchExplanations,
  deleteExplanation,
  cancelExplanation,
  setFilters,
  setPagination,
} from "../redux/slices/explanationsSlice";
import { AppDispatch, RootState } from "../redux/store";
import { useNavigate } from "react-router-dom";

import { Divider } from "@mui/material";
import OpenInNewIcon from "@mui/icons-material/OpenInNew";

import {
  Image,
  LineChart,
  Table as TableIcon,
  FileText,
  Folder,
} from "lucide-react";
import RefreshIcon from "@mui/icons-material/Refresh";
const ExplanationsManagement: React.FC = () => {
  const dispatch = useDispatch<AppDispatch>();
  const navigate = useNavigate();

  const { explanations, pagination, filters, loading, actionLoading } =
    useSelector((state: RootState) => state.explanations);

  console.log("Explanations data:", explanations, pagination);

  const [searchQuery, setSearchQuery] = useState<string>("");
  const [deleteDialogOpen, setDeleteDialogOpen] = useState<boolean>(false);
  const [cancelDialogOpen, setCancelDialogOpen] = useState<boolean>(false);
  const [createDialogOpen, setCreateDialogOpen] = useState<boolean>(false);
  const [selectedExplanationForAction, setSelectedExplanationForAction] =
    useState<Explanation | null>(null);
  const [progressDialogOpen, setProgressDialogOpen] = useState<boolean>(false);

  useEffect(() => {
    dispatch(
      fetchExplanations({
        ...filters,
        page: pagination.page,
        limit: pagination.limit,
      }),
    );
  }, [dispatch, filters, pagination.page, pagination.limit]);

  // Add null safety checks to all helper functions
  const isExplanationCompleted = (explanation: Explanation | null): boolean => {
    if (!explanation?.execution) return false;
    const status = explanation.execution.status;
    return status === "explained" || status === "Explained";
  };

  const isExplanationProcessing = (
    explanation: Explanation | null,
  ): boolean => {
    if (!explanation?.execution) return false;
    const status = explanation.execution.status;
    return (
      status === "processing" || status === "Processing" || status === "pending"
    );
  };

  // const canRegenerateExplanation = (explanation: Explanation | null): boolean => {
  //   if (!explanation?.execution) return false;
  //   const status = explanation.execution.status;
  //   return status === 'failed' || status === 'Failed' || status === 'canceled' || status === 'Canceled';
  // };

  const getMethodsDisplay = (explanation: Explanation | null) => {
    if (!explanation?.xai_config) {
      return (
        <Typography variant="caption" color="text.secondary">
          No methods
        </Typography>
      );
    }

    // Try new schema first, fallback to old
    const methods = explanation.xai_config.methods || [
      explanation.xai_config.method,
    ];

    if (!methods || methods.length === 0 || !methods[0]) {
      return (
        <Typography variant="caption" color="text.secondary">
          No methods
        </Typography>
      );
    }

    // Multi-method display
    return (
      <Stack direction="row" spacing={0.5} flexWrap="wrap">
        {methods.filter(Boolean).map((method: string) => {
          //  FIXED: Access as plain object, not Map
          const methodExecution =
            explanation.execution?.method_executions?.[method];
          const methodStatus = methodExecution?.status || "pending";

          //console.log(`🔧 DEBUG Method ${method} status:`, methodStatus, 'execution:', methodExecution);

          const chipColor =
            methodStatus === "explained"
              ? "success"
              : methodStatus === "processing"
                ? "warning"
                : methodStatus === "failed"
                  ? "error"
                  : "default";

          return (
            <Chip
              key={method}
              label={method.toUpperCase()}
              size="small"
              color={chipColor}
              variant="outlined"
              sx={{
                fontSize: "0.65rem",
                height: "18px",
                minWidth: "auto",
                "& .MuiChip-label": { px: 0.5 },
              }}
            />
          );
        })}
      </Stack>
    );
  };

  const getViewButtonProps = (explanation: Explanation | null) => {
    if (isExplanationCompleted(explanation)) {
      return {
        icon: <DashboardIcon fontSize="small" />,
        tooltip: "View XAI Dashboard",
        color: "#3b82f6",
      };
    }
    return {
      icon: <VisibilityIcon fontSize="small" />,
      tooltip: "View Details",
      color: "#3b82f6",
    };
  };

  const handlePageChange = (
    _event: React.ChangeEvent<unknown>,
    value: number,
  ) => {
    dispatch(setPagination({ page: value }));
  };

  const handleSearchChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const value = e.target.value;
    setSearchQuery(value);
    dispatch(setFilters({ search: value }));
    dispatch(setPagination({ page: 1 }));
  };

  const handleClearSearch = () => {
    setSearchQuery("");
    dispatch(setFilters({ search: "" }));
  };

  const handleViewExplanation = (explanation: Explanation | null) => {
    if (!explanation) {
      toast.error("Invalid explanation data");
      return;
    }

    try {
      if (isExplanationCompleted(explanation)) {
        // Determine which method to show (use first available method)
        const methods = explanation.xai_config?.methods || [
          explanation.xai_config?.method,
        ];
        const primaryMethod = methods && methods[0] ? methods[0] : "shap";

        navigate(
          `/explanations/${explanation.explanation_id}/dashboard?method=${primaryMethod}`,
        );
      } else {
        setSelectedExplanationForAction(explanation);
        setProgressDialogOpen(true);
      }
    } catch (error) {
      console.error("Failed to view explanation:", error);
      toast.error("Failed to load explanation details");
    }
  };

  const handleDeleteExplanation = (explanation: Explanation | null) => {
    if (!explanation) return;
    setSelectedExplanationForAction(explanation);
    setDeleteDialogOpen(true);
  };

  const handleCancelExplanation = (explanation: Explanation | null) => {
    if (!explanation) return;
    setSelectedExplanationForAction(explanation);
    setCancelDialogOpen(true);
  };

  const confirmDelete = async () => {
    if (selectedExplanationForAction) {
      try {
        await dispatch(
          deleteExplanation(selectedExplanationForAction.explanation_id),
        ).unwrap();
        setDeleteDialogOpen(false);
        setSelectedExplanationForAction(null);
        toast.success("Explanation deleted successfully!");
      } catch (error: any) {
        console.error("Failed to delete explanation:", error);
        toast.error(error?.message || "Failed to delete explanation");
      }
    }
  };

  const confirmCancel = async () => {
    if (selectedExplanationForAction) {
      try {
        await dispatch(
          cancelExplanation(selectedExplanationForAction.explanation_id),
        ).unwrap();
        setCancelDialogOpen(false);
        setSelectedExplanationForAction(null);
        toast.success("Explanation cancelled successfully!");
      } catch (error: any) {
        console.error("Failed to cancel explanation:", error);
        toast.error(error?.message || "Failed to cancel explanation");
      }
    }
  };


  //  Complete status chip function for both old and new statuses
  const getStatusChip = (status: any) => {
    // Handled null, undefined, or empty values
    if (!status) {
      return (
        <Chip
          label="Unknown"
          size="small"
          sx={{
            bgcolor: "#f3f4f6",
            color: "#6b7280",
            fontWeight: 600,
            borderRadius: "20px",
          }}
        />
      );
    }

    const statusString = String(status).toLowerCase();

    const statusConfig: Record<string, { bgcolor: string; textColor: string }> =
      {
        // New schema statuses (lowercase)
        explained: { bgcolor: "#d1fae5", textColor: "#059669" },
        processing: { bgcolor: "#fef3c7", textColor: "#d97706" },
        pending: { bgcolor: "#fef3c7", textColor: "#d97706" },
        partial: { bgcolor: "#fde047", textColor: "#ca8a04" }, // Yellow for partial completion
        failed: { bgcolor: "#fee2e2", textColor: "#dc2626" },
        canceled: { bgcolor: "#e5e7eb", textColor: "#6b7280" },

        // Old schema statuses (capitalized) - for backward compatibility
        Explained: { bgcolor: "#d1fae5", textColor: "#059669" },
        Processing: { bgcolor: "#fef3c7", textColor: "#d97706" },
        Canceled: { bgcolor: "#e5e7eb", textColor: "#6b7280" },
        Failed: { bgcolor: "#fee2e2", textColor: "#dc2626" },
      };

    const config = statusConfig[statusString] ||
      statusConfig[status] || {
        bgcolor: "#f3f4f6",
        textColor: "#6b7280",
      };

    return (
      <Chip
        label={status}
        size="small"
        sx={{
          bgcolor: config.bgcolor,
          color: config.textColor,
          fontWeight: 600,
          borderRadius: "20px",
        }}
      />
    );
  };

  const getModalityIcon = (modality: string): JSX.Element => {
    const icons: Record<string, JSX.Element> = {
      Tabular: <TableIcon size={15} />,
      Image: <Image size={15} />,
      Timeseries: <LineChart size={15} />,
      TimeSeries: <LineChart size={15} />,
      Text: <FileText size={15} />,
    };

    return icons[modality] || <Folder size={20} />;
  };

  const getTimeAgo = (timestamp: string): string => {
    if (!timestamp) return "Unknown time";

    try {
      const date = new Date(timestamp);
      const now = new Date();
      const diffMs = now.getTime() - date.getTime();
      const diffMins = Math.floor(diffMs / 60000);

      if (diffMins < 1) return "Just now";
      if (diffMins < 60) return `${diffMins} min ago`;
      if (diffMins < 1440) return `${Math.floor(diffMins / 60)} hours ago`;
      return `${Math.floor(diffMins / 1440)} days ago`;
    } catch {
      return "Invalid date";
    }
  };

  const handleRefresh = () => {
    dispatch(
      fetchExplanations({
        ...filters,
        page: pagination.page,
        limit: pagination.limit,
      }),
    );
  };

  return (
    <Box>
      <ToastContainer
        position="top-right"
        autoClose={3000}
        hideProgressBar={false}
        newestOnTop={false}
        closeOnClick
        rtl={false}
        pauseOnFocusLoss
        draggable
        pauseOnHover
        theme="light"
      />

      {/* Header */}
      <Box className="flex justify-between items-center mb-8">
        <h1
          style={{
            fontSize: 60,
            lineHeight: 1.02,
            letterSpacing: "-0.03em",
            margin: "0 0 16px",
            fontWeight: 800,
          }}
        >
          Explanations
        </h1>
        <Button
          variant="contained"
          color="secondary"
          startIcon={<AddIcon />}
          size="large"
          sx={{ px: 4, py: 1.5, fontSize: "1rem", fontWeight: 600 }}
          onClick={() => setCreateDialogOpen(true)}
        >
          New Explanation
        </Button>
      </Box>

      {/* Search Bar */}
      <Box className="mb-6 flex items-center gap-3">
        <TextField
          fullWidth
          placeholder="Search explanations (ID,model,status,data type,description)"
          value={searchQuery}
          onChange={handleSearchChange}
          InputProps={{
            startAdornment: (
              <InputAdornment position="start">
                <SearchIcon />
              </InputAdornment>
            ),
            endAdornment: searchQuery && (
              <InputAdornment position="end">
                <IconButton size="small" onClick={handleClearSearch}>
                  <CloseIcon />
                </IconButton>
              </InputAdornment>
            ),
          }}
          sx={{
            maxWidth: 500,
            "& .MuiOutlinedInput-root": {
              bgcolor: "white",
              boxShadow: "0 1px 3px rgba(0,0,0,0.1)",
            },
          }}
        />

        {/* 🔄 Refresh Button */}
        <Tooltip title="Refresh">
          <IconButton
            onClick={handleRefresh}
            sx={{
              border: "1px solid #e2e8f0",
              bgcolor: "white",
              width: 40,
              height: 40,
              "&:hover": {
                bgcolor: "#f1f5f9",
              },
            }}
          >
            <RefreshIcon fontSize="small" />
          </IconButton>
        </Tooltip>
      </Box>

      {loading && <LinearProgress sx={{ mb: 2 }} />}

      {/* Table */}
      <TableContainer component={Paper} sx={{ borderRadius: 3 }}>
        <Table>
          <TableHead>
            <TableRow sx={{ bgcolor: "#f1f5f9" }}>
              <TableCell sx={{ fontWeight: 600, color: "#475569" }}>
                ID
              </TableCell>
              <TableCell sx={{ fontWeight: 600, color: "#475569" }}>
                Description
              </TableCell>
              <TableCell sx={{ fontWeight: 600, color: "#475569" }}>
                Time
              </TableCell>
              <TableCell sx={{ fontWeight: 600, color: "#475569" }}>
                Data Type
              </TableCell>
              <TableCell sx={{ fontWeight: 600, color: "#475569" }}>
                Status
              </TableCell>
              <TableCell sx={{ fontWeight: 600, color: "#475569" }}>
                Actions
              </TableCell>
            </TableRow>
          </TableHead>
          <TableBody>
            {explanations.length === 0 && !loading ? (
              <TableRow>
                <TableCell colSpan={6} align="center" sx={{ py: 8 }}>
                  <Typography variant="body1" color="text.secondary">
                    No explanations found
                  </Typography>
                </TableCell>
              </TableRow>
            ) : (
              explanations.filter(Boolean).map((explanation: Explanation) => {
                const viewButtonProps = getViewButtonProps(explanation);

                return (
                  <TableRow
                    key={explanation._id || explanation.explanation_id}
                    sx={{
                      "&:hover": { bgcolor: "#f8fafc" },
                      transition: "background-color 0.2s",
                    }}
                  >
                    {/* ID + Methods */}
                    <TableCell>
                      <Typography
                        variant="body2"
                        fontWeight={600}
                        color="primary"
                      >
                        {explanation.explanation_id || "Unknown ID"}
                      </Typography>
                      {getMethodsDisplay(explanation)}
                    </TableCell>

                    {/* Description */}
                    <TableCell>
                      <Typography variant="body2" sx={{ maxWidth: 400 }}>
                        {explanation.context?.purpose || "No description"}
                      </Typography>
                    </TableCell>

                    {/* Time */}
                    <TableCell>
                      <Typography variant="body2" color="text.secondary">
                        {getTimeAgo(explanation.createdAt)}
                      </Typography>
                    </TableCell>

                    {/* Modality */}
                    <TableCell>
                      <Box display="flex" alignItems="center" gap={1}>
                        {getModalityIcon(explanation.xai_config?.modality)}

                        <Typography variant="body2" color="text.primary">
                          {explanation.xai_config?.modality || "Unknown"}
                        </Typography>
                      </Box>
                    </TableCell>

                    {/* Status */}
                    <TableCell>
                      {getStatusChip(explanation.execution?.status)}
                    </TableCell>

                    {/* Actions */}
                    <TableCell>
                      <Box className="flex gap-2">
                        <Tooltip title={viewButtonProps.tooltip}>
                          <IconButton
                            size="small"
                            onClick={() => handleViewExplanation(explanation)}
                            sx={{
                              color: viewButtonProps.color,
                              border: `1px solid ${viewButtonProps.color}`,
                              "&:hover": {
                                bgcolor: viewButtonProps.color,
                                color: "white",
                              },
                            }}
                          >
                            {viewButtonProps.icon}
                          </IconButton>
                        </Tooltip>

                        {isExplanationProcessing(explanation) && (
                          <Tooltip title="Cancel">
                            <IconButton
                              size="small"
                              onClick={() =>
                                handleCancelExplanation(explanation)
                              }
                              sx={{
                                color: "#f59e0b",
                                border: "1px solid #f59e0b",
                                "&:hover": {
                                  bgcolor: "#f59e0b",
                                  color: "white",
                                },
                              }}
                            >
                              <CancelIcon fontSize="small" />
                            </IconButton>
                          </Tooltip>
                        )}

                        <Tooltip title="Delete">
                          <IconButton
                            size="small"
                            onClick={() => handleDeleteExplanation(explanation)}
                            sx={{
                              color: "#ef4444",
                              border: "1px solid #ef4444",
                              "&:hover": { bgcolor: "#ef4444", color: "white" },
                            }}
                          >
                            <DeleteIcon fontSize="small" />
                          </IconButton>
                        </Tooltip>
                      </Box>
                    </TableCell>
                  </TableRow>
                );
              })
            )}
          </TableBody>
        </Table>
      </TableContainer>

      {/* Pagination */}
      {pagination.pages > 1 && (
        <Box className="flex justify-center mt-6">
          <Pagination
            count={pagination.pages}
            page={pagination.page}
            onChange={handlePageChange}
            color="primary"
            size="large"
          />
        </Box>
      )}

      {/* Create Dialog */}
      <CreateExplanationDialog
        open={createDialogOpen}
        onClose={() => setCreateDialogOpen(false)}
      />

      {/* Delete Confirmation Dialog */}
      <Dialog
        open={deleteDialogOpen}
        onClose={() => setDeleteDialogOpen(false)}
      >
        <DialogTitle>Confirm Delete</DialogTitle>
        <DialogContent>
          <Typography>
            Are you sure you want to delete explanation{" "}
            <strong>{selectedExplanationForAction?.explanation_id}</strong>?
            This action cannot be undone.
          </Typography>
        </DialogContent>
        <DialogActions>
          <Button onClick={() => setDeleteDialogOpen(false)} variant="outlined">
            Cancel
          </Button>
          <Button
            onClick={confirmDelete}
            variant="contained"
            disabled={actionLoading}
          >
            Delete
          </Button>
        </DialogActions>
      </Dialog>

      {/* Cancel Confirmation Dialog */}
      <Dialog
        open={cancelDialogOpen}
        onClose={() => setCancelDialogOpen(false)}
      >
        <DialogTitle>Confirm Cancel</DialogTitle>
        <DialogContent>
          <Typography>
            Are you sure you want to cancel the processing of explanation{" "}
            <strong>{selectedExplanationForAction?.explanation_id}</strong>?
          </Typography>
        </DialogContent>
        <DialogActions>
          <Button onClick={() => setCancelDialogOpen(false)} variant="outlined">
            No
          </Button>
          <Button
            onClick={confirmCancel}
            variant="contained"
            color="warning"
            disabled={actionLoading}
          >
            Yes, Cancel
          </Button>
        </DialogActions>
      </Dialog>

      {/* Processing Dialog */}
      <Dialog
        open={progressDialogOpen}
        onClose={() => setProgressDialogOpen(false)}
        PaperProps={{
          sx: { borderRadius: 2, minWidth: 480, overflow: "hidden" },
        }}
      >
        {/* Header with colored left border */}
        {["failed", "partial"].includes(
          selectedExplanationForAction?.execution?.status ?? "",
        ) &&
          (() => {
            const methodExecutions =
              selectedExplanationForAction?.execution?.method_executions || {};
            const failedCount = Object.values(methodExecutions).filter(
              (e: any) => e.status === "failed",
            ).length;
            const explainedCount = Object.values(methodExecutions).filter(
              (e: any) => e.status === "explained",
            ).length;
            const isPartial = explainedCount > 0 && failedCount > 0;
            const borderColor = isPartial ? "#f97316" : "#ef4444";

            return (
              <>
                <Box sx={{ display: "flex", alignItems: "stretch" }}>
                  <Box
                    sx={{
                      width: 4,
                      bgcolor: borderColor,
                      flexShrink: 0,
                      borderRadius: "8px 0 0 0",
                    }}
                  />
                  <Box
                    sx={{
                      flex: 1,
                      px: 2,
                      py: 1.75,
                      display: "flex",
                      alignItems: "center",
                      justifyContent: "space-between",
                    }}
                  >
                    <Box>
                      <Typography fontWeight={500} fontSize={15}>
                        {selectedExplanationForAction?.explanation_id}
                      </Typography>
                      <Typography fontSize={13} color="text.secondary">
                        {isPartial
                          ? `Partially complete · ${explainedCount} explained · ${failedCount} failed`
                          : `Failed to generate · ${failedCount} of ${Object.keys(methodExecutions).length} methods failed`}
                      </Typography>
                    </Box>
                    <IconButton
                      size="small"
                      onClick={() => setProgressDialogOpen(false)}
                    >
                      <CloseIcon fontSize="small" />
                    </IconButton>
                  </Box>
                </Box>

                <Divider />

                <DialogContent sx={{ pt: 1.5, pb: 2 }}>
                  <Box
                    sx={{ display: "flex", flexDirection: "column", gap: 1 }}
                  >
                    {Object.entries(methodExecutions).map(
                      ([method, exec]: [string, any]) => (
                        <Box
                          key={method}
                          sx={{
                            border: "1px solid",
                            borderColor:
                              exec.status === "failed" ? "#fca5a5" : "#86efac",
                            borderRadius: 1.5,
                            overflow: "hidden",
                          }}
                        >
                          <Box
                            sx={{
                              display: "flex",
                              alignItems: "center",
                              justifyContent: "space-between",
                              px: 1.5,
                              py: 1.25,
                            }}
                          >
                            <Box
                              sx={{
                                display: "flex",
                                alignItems: "center",
                                gap: 1,
                              }}
                            >
                              <Box
                                sx={{
                                  width: 8,
                                  height: 8,
                                  borderRadius: "50%",
                                  bgcolor:
                                    exec.status === "failed"
                                      ? "#ef4444"
                                      : "#22c55e",
                                  flexShrink: 0,
                                }}
                              />
                              <Typography fontSize={12} fontWeight={500}>
                                {method.toUpperCase()}
                              </Typography>
                              <Chip
                                label={
                                  exec.status === "failed"
                                    ? "Failed"
                                    : "Explained"
                                }
                                size="small"
                                variant="outlined"
                                color={
                                  exec.status === "failed" ? "error" : "success"
                                }
                                sx={{ height: 18, fontSize: 11 }}
                              />
                            </Box>
                          </Box>

                          {exec.status === "failed" && exec.error_message && (
                            <Box
                              sx={{
                                borderTop: "1px solid #fca5a5",
                                px: 1.5,
                                py: 1,
                                bgcolor: "#fef2f2",
                              }}
                            >
                              <Typography
                                sx={{
                                  fontFamily: "monospace",
                                  fontSize: 12,
                                  color: "#b91c1c",
                                  wordBreak: "break-word",
                                }}
                              >
                                {exec.error_message}
                              </Typography>
                            </Box>
                          )}

                          {exec.status === "explained" && (
                            <Box
                              sx={{
                                borderTop: "1px solid #86efac",
                                px: 1.5,
                                py: 1,
                                bgcolor: "#f0fdf4",
                              }}
                            >
                              <Button
                                size="small"
                                endIcon={
                                  <OpenInNewIcon sx={{ fontSize: 13 }} />
                                }
                                onClick={() => {
                                  setProgressDialogOpen(false);
                                  navigate(
                                    `/explanations/${selectedExplanationForAction?.explanation_id}/dashboard?method=${method}`,
                                  );
                                }}
                                sx={{
                                  fontSize: 12,
                                  py: 0.5,
                                  color: "#15803d",
                                  borderColor: "#86efac",
                                  border: "0.5px solid",
                                }}
                              >
                                View explanation
                              </Button>
                            </Box>
                          )}
                        </Box>
                      ),
                    )}
                  </Box>
                </DialogContent>
              </>
            );
          })()}

        {/* Processing state */}
        {isExplanationProcessing(selectedExplanationForAction) && (
          <>
            <DialogTitle
              sx={{
                display: "flex",
                alignItems: "center",
                justifyContent: "space-between",
                pb: 1.5,
                borderBottom: "1px solid",
                borderColor: "divider",
                fontWeight: 500,
                fontSize: 15,
              }}
            >
              {selectedExplanationForAction?.explanation_id}
              <IconButton
                size="small"
                onClick={() => setProgressDialogOpen(false)}
              >
                <CloseIcon fontSize="small" />
              </IconButton>
            </DialogTitle>
            <DialogContent sx={{ pt: 2 }}>
              <Typography fontSize={13} color="text.secondary" mb={2}>
                Explanation is being generated. This may take a few minutes.
              </Typography>
              <LinearProgress sx={{ borderRadius: 1 }} />
            </DialogContent>
          </>
        )}

        <DialogActions
          sx={{
            px: 2,
            py: 1.25,
            borderTop: "1px solid",
            borderColor: "divider",
          }}
        >
          <Button
            onClick={() => setProgressDialogOpen(false)}
            variant="contained"
            size="small"
          >
            Close
          </Button>
        </DialogActions>
      </Dialog>
    </Box>
  );
};

export default ExplanationsManagement;
