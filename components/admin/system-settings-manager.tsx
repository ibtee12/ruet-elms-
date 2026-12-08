"use client";

import * as React from "react";
import { useState } from "react";
import { toast } from "sonner";
import {
  Upload,
  TrendingUp,
  AlertTriangle,
  BellRing,
  Building2,
  RotateCcw,
  Save,
  Plus,
  X,
  Info,
} from "lucide-react";
import {
  SystemSettingKey,
  SystemSettingsMap,
  reminderWindowTokenSchema,
} from "@/lib/validations/settings";
import { SystemSettingsState } from "@/services/settings";
import {
  updateSystemSettingAction,
  resetSystemSettingAction,
} from "@/actions/settings";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { ConfirmDialog } from "@/components/shared/confirm-dialog";
import { formatDhaka } from "@/lib/datetime";
import { cn } from "@/lib/utils";

interface SystemSettingsManagerProps {
  initialState: SystemSettingsState;
}

interface TabMeta {
  key: SystemSettingKey;
  label: string;
  description: string;
  icon: React.ComponentType<{ className?: string }>;
}

const TABS: TabMeta[] = [
  {
    key: "upload_limits",
    label: "Upload Limits",
    description: "Maximum file sizes enforced during material and assignment uploads.",
    icon: Upload,
  },
  {
    key: "progress_weights",
    label: "Progress Weights",
    description: "Relative weights used by the weighted student academic progress engine.",
    icon: TrendingUp,
  },
  {
    key: "risk_thresholds",
    label: "Risk Thresholds",
    description: "Scoring thresholds and point weights used for at-risk student detection.",
    icon: AlertTriangle,
  },
  {
    key: "reminder_windows",
    label: "Reminder Windows",
    description: "Automated deadline reminder intervals processed by the reminder cron job.",
    icon: BellRing,
  },
  {
    key: "institution_profile",
    label: "Institution Profile",
    description: "Institution identity, active academic term label, and display timezone.",
    icon: Building2,
  },
];

function parseWindowDurationMs(token: string): number {
  const match = token.trim().toLowerCase().match(/^(\d+)(d|h|m)$/);
  if (!match) return 0;
  const count = parseInt(match[1], 10);
  const unit = match[2];
  if (unit === "d") return count * 24 * 60 * 60 * 1000;
  if (unit === "h") return count * 60 * 60 * 1000;
  return count * 60 * 1000;
}

export function SystemSettingsManager({
  initialState,
}: SystemSettingsManagerProps) {
  const [activeTab, setActiveTab] = useState<SystemSettingKey>("upload_limits");
  const [settings, setSettings] = useState<SystemSettingsMap>(
    initialState.settings
  );
  const [updatedAt, setUpdatedAt] = useState<
    Record<SystemSettingKey, string | null>
  >(initialState.updatedAt);
  const [fieldErrors, setFieldErrors] = useState<Record<string, string>>({});
  const [isSaving, setIsSaving] = useState(false);
  const [isResetting, setIsResetting] = useState(false);
  const [resetDialogOpen, setResetDialogOpen] = useState(false);
  const [newWindowInput, setNewWindowInput] = useState("");
  const [newWindowError, setNewWindowError] = useState<string | null>(null);

  const activeMeta = TABS.find((t) => t.key === activeTab) ?? TABS[0];

  const handleTabChange = (key: SystemSettingKey) => {
    setActiveTab(key);
    setFieldErrors({});
    setNewWindowError(null);
  };

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    setFieldErrors({});
    setIsSaving(true);

    try {
      const result = await updateSystemSettingAction(
        activeTab,
        settings[activeTab]
      );

      if (!result.success) {
        setFieldErrors(result.fieldErrors || {});
        toast.error(result.error);
        return;
      }

      setSettings((prev) => ({
        ...prev,
        [activeTab]: result.value,
      }));
      setUpdatedAt((prev) => ({
        ...prev,
        [activeTab]: result.updatedAt,
      }));
      toast.success(`${activeMeta.label} saved successfully.`);
    } catch (err: unknown) {
      toast.error(
        err instanceof Error ? err.message : "Failed to update setting."
      );
    } finally {
      setIsSaving(false);
    }
  };

  const handleConfirmReset = async () => {
    setFieldErrors({});
    setIsResetting(true);

    try {
      const result = await resetSystemSettingAction(activeTab);
      if (!result.success) {
        toast.error(result.error);
        return;
      }

      setSettings((prev) => ({
        ...prev,
        [activeTab]: result.value,
      }));
      setUpdatedAt((prev) => ({
        ...prev,
        [activeTab]: result.updatedAt,
      }));
      toast.success(`${activeMeta.label} reset to defaults.`);
    } catch (err: unknown) {
      toast.error(
        err instanceof Error ? err.message : "Failed to reset setting."
      );
    } finally {
      setIsResetting(false);
    }
  };

  const handleAddReminderWindow = () => {
    setNewWindowError(null);
    const parsed = reminderWindowTokenSchema.safeParse(newWindowInput);
    if (!parsed.success) {
      setNewWindowError(
        parsed.error.issues[0]?.message || "Invalid window format."
      );
      return;
    }

    const token = parsed.data;
    const current = settings.reminder_windows.windows;
    if (current.includes(token)) {
      setNewWindowError(`Window '${token}' is already configured.`);
      return;
    }
    if (current.length >= 10) {
      setNewWindowError("Maximum of 10 reminder windows allowed.");
      return;
    }

    const sorted = [...current, token].sort(
      (a, b) => parseWindowDurationMs(b) - parseWindowDurationMs(a)
    );

    setSettings((prev) => ({
      ...prev,
      reminder_windows: { windows: sorted },
    }));
    setNewWindowInput("");
  };

  const handleRemoveReminderWindow = (token: string) => {
    const current = settings.reminder_windows.windows;
    if (current.length <= 1) {
      toast.error("At least one reminder window must remain configured.");
      return;
    }

    setSettings((prev) => ({
      ...prev,
      reminder_windows: {
        windows: current.filter((w) => w !== token),
      },
    }));
  };

  const progressSum =
    Number(settings.progress_weights.lecture || 0) +
    Number(settings.progress_weights.assignment || 0) +
    Number(settings.progress_weights.quiz || 0);

  const maxRiskScore =
    Number(settings.risk_thresholds.lowQuizAveragePoints || 0) +
    Number(settings.risk_thresholds.lateSubmissionsPoints || 0) +
    Number(settings.risk_thresholds.missedAssignmentsPoints || 0) +
    Number(settings.risk_thresholds.inactiveDaysPoints || 0) +
    Number(settings.risk_thresholds.lowAssignmentAveragePoints || 0);

  return (
    <div className="space-y-6">
      {/* Category Tabs */}
      <div className="border-b border-border overflow-x-auto scrollbar-none">
        <nav
          role="tablist"
          aria-label="System Settings Categories"
          className="flex items-center gap-1.5 py-2 min-w-max"
        >
          {TABS.map((tab) => {
            const Icon = tab.icon;
            const isActive = activeTab === tab.key;
            return (
              <button
                key={tab.key}
                type="button"
                role="tab"
                aria-selected={isActive}
                onClick={() => handleTabChange(tab.key)}
                className={cn(
                  "inline-flex items-center gap-2 px-3.5 py-2 rounded-xl text-xs font-semibold transition-all focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring",
                  isActive
                    ? "bg-primary text-primary-foreground shadow-xs font-bold"
                    : "text-muted hover:text-foreground hover:bg-surface-muted"
                )}
              >
                <Icon className="w-4 h-4 shrink-0" aria-hidden="true" />
                <span>{tab.label}</span>
              </button>
            );
          })}
        </nav>
      </div>

      {/* Active Settings Form Card */}
      <form
        onSubmit={handleSave}
        className="rounded-2xl border border-border bg-surface p-6 sm:p-8 shadow-xs space-y-6"
      >
        <div className="flex flex-col sm:flex-row sm:items-start sm:justify-between gap-2 pb-4 border-b border-border">
          <div>
            <h2 className="text-lg font-bold text-foreground flex items-center gap-2">
              <activeMeta.icon className="w-5 h-5 text-primary" />
              <span>{activeMeta.label}</span>
            </h2>
            <p className="text-xs text-muted mt-1">{activeMeta.description}</p>
          </div>
          <div className="text-[11px] text-muted font-mono shrink-0">
            {updatedAt[activeTab]
              ? `Last saved: ${formatDhaka(updatedAt[activeTab]!)}`
              : "Using system defaults"}
          </div>
        </div>

        {/* TAB 1: UPLOAD LIMITS */}
        {activeTab === "upload_limits" && (
          <div className="space-y-4">
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-5">
              <Input
                type="number"
                min={1}
                max={200}
                step={1}
                required
                label="Max Course Material Size (MB)"
                helperText="Enforced by storage validation for uploaded lecture files (1–200 MB)."
                value={settings.upload_limits.maxMaterialSizeMb}
                error={fieldErrors.maxMaterialSizeMb}
                onChange={(e) =>
                  setSettings((prev) => ({
                    ...prev,
                    upload_limits: {
                      ...prev.upload_limits,
                      maxMaterialSizeMb: Number(e.target.value),
                    },
                  }))
                }
              />

              <Input
                type="number"
                min={1}
                max={200}
                step={1}
                required
                label="Default Max Assignment Upload Size (MB)"
                helperText="Default file size ceiling suggested when teachers create assignments (1–200 MB)."
                value={settings.upload_limits.maxAssignmentSizeMb}
                error={fieldErrors.maxAssignmentSizeMb}
                onChange={(e) =>
                  setSettings((prev) => ({
                    ...prev,
                    upload_limits: {
                      ...prev.upload_limits,
                      maxAssignmentSizeMb: Number(e.target.value),
                    },
                  }))
                }
              />
            </div>
          </div>
        )}

        {/* TAB 2: PROGRESS WEIGHTS */}
        {activeTab === "progress_weights" && (
          <div className="space-y-5">
            <div className="p-3.5 rounded-xl bg-surface-muted/60 border border-border text-xs text-muted flex items-start gap-2.5">
              <Info className="w-4 h-4 text-primary shrink-0 mt-0.5" />
              <div className="space-y-1">
                <p className="text-foreground font-medium">
                  Current weight sum:{" "}
                  <span className="font-mono font-bold">
                    {progressSum.toFixed(2)}
                  </span>{" "}
                  {Math.abs(progressSum - 1) > 0.001 && (
                    <span className="text-amber-600 dark:text-amber-400">
                      (Normalized automatically at calculation time)
                    </span>
                  )}
                </p>
                <p>
                  When a course has no quizzes or no materials yet, the progress
                  engine automatically renormalizes remaining active weights to
                  sum to 1.0.
                </p>
              </div>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-3 gap-5">
              <Input
                type="number"
                min={0}
                max={1}
                step={0.05}
                required
                label="Lecture Materials Weight"
                helperText="Default: 0.30 (0.00 to 1.00)"
                value={settings.progress_weights.lecture}
                error={fieldErrors.lecture}
                onChange={(e) =>
                  setSettings((prev) => ({
                    ...prev,
                    progress_weights: {
                      ...prev.progress_weights,
                      lecture: Number(e.target.value),
                    },
                  }))
                }
              />

              <Input
                type="number"
                min={0}
                max={1}
                step={0.05}
                required
                label="Assignments Weight"
                helperText="Default: 0.30 (0.00 to 1.00)"
                value={settings.progress_weights.assignment}
                error={fieldErrors.assignment}
                onChange={(e) =>
                  setSettings((prev) => ({
                    ...prev,
                    progress_weights: {
                      ...prev.progress_weights,
                      assignment: Number(e.target.value),
                    },
                  }))
                }
              />

              <Input
                type="number"
                min={0}
                max={1}
                step={0.05}
                required
                label="Quizzes Weight"
                helperText="Default: 0.40 (0.00 to 1.00)"
                value={settings.progress_weights.quiz}
                error={fieldErrors.quiz}
                onChange={(e) =>
                  setSettings((prev) => ({
                    ...prev,
                    progress_weights: {
                      ...prev.progress_weights,
                      quiz: Number(e.target.value),
                    },
                  }))
                }
              />
            </div>
          </div>
        )}

        {/* TAB 3: RISK THRESHOLDS */}
        {activeTab === "risk_thresholds" && (
          <div className="space-y-5">
            <div className="p-3.5 rounded-xl bg-surface-muted/60 border border-border text-xs text-muted flex items-start gap-2.5">
              <Info className="w-4 h-4 text-primary shrink-0 mt-0.5" />
              <div className="space-y-1">
                <p className="text-foreground font-medium">
                  Risk level cutoffs are fixed at{" "}
                  <span className="font-mono">LOW (0–29)</span>,{" "}
                  <span className="font-mono">MEDIUM (30–59)</span>, and{" "}
                  <span className="font-mono">HIGH (60+)</span>.
                </p>
                <p>
                  Maximum achievable risk score with current point weights:{" "}
                  <span className="font-mono font-semibold text-foreground">
                    {maxRiskScore} pts
                  </span>{" "}
                  (capped at 100 in snapshots).
                </p>
              </div>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-5">
              <Input
                type="number"
                min={0}
                max={100}
                step={1}
                required
                label="Low Quiz Avg Threshold (%)"
                helperText="Triggers below this quiz average (default 50%)."
                value={settings.risk_thresholds.lowQuizAverageThreshold}
                error={fieldErrors.lowQuizAverageThreshold}
                onChange={(e) =>
                  setSettings((prev) => ({
                    ...prev,
                    risk_thresholds: {
                      ...prev.risk_thresholds,
                      lowQuizAverageThreshold: Number(e.target.value),
                    },
                  }))
                }
              />

              <Input
                type="number"
                min={0}
                max={100}
                step={1}
                required
                label="Low Quiz Avg Risk Points"
                helperText="Points added when quiz average is low (default 30)."
                value={settings.risk_thresholds.lowQuizAveragePoints}
                error={fieldErrors.lowQuizAveragePoints}
                onChange={(e) =>
                  setSettings((prev) => ({
                    ...prev,
                    risk_thresholds: {
                      ...prev.risk_thresholds,
                      lowQuizAveragePoints: Number(e.target.value),
                    },
                  }))
                }
              />

              <Input
                type="number"
                min={0}
                max={100}
                step={1}
                required
                label="Missed Assignments Risk Points"
                helperText="Points added when any past-due assignment is unsubmitted (default 20)."
                value={settings.risk_thresholds.missedAssignmentsPoints}
                error={fieldErrors.missedAssignmentsPoints}
                onChange={(e) =>
                  setSettings((prev) => ({
                    ...prev,
                    risk_thresholds: {
                      ...prev.risk_thresholds,
                      missedAssignmentsPoints: Number(e.target.value),
                    },
                  }))
                }
              />

              <Input
                type="number"
                min={1}
                max={20}
                step={1}
                required
                label="Late Submissions Count Threshold"
                helperText="Triggers at or above this many late submissions (default 2)."
                value={settings.risk_thresholds.lateSubmissionsThreshold}
                error={fieldErrors.lateSubmissionsThreshold}
                onChange={(e) =>
                  setSettings((prev) => ({
                    ...prev,
                    risk_thresholds: {
                      ...prev.risk_thresholds,
                      lateSubmissionsThreshold: Number(e.target.value),
                    },
                  }))
                }
              />

              <Input
                type="number"
                min={0}
                max={100}
                step={1}
                required
                label="Late Submissions Risk Points"
                helperText="Points added when late count reaches threshold (default 20)."
                value={settings.risk_thresholds.lateSubmissionsPoints}
                error={fieldErrors.lateSubmissionsPoints}
                onChange={(e) =>
                  setSettings((prev) => ({
                    ...prev,
                    risk_thresholds: {
                      ...prev.risk_thresholds,
                      lateSubmissionsPoints: Number(e.target.value),
                    },
                  }))
                }
              />

              <Input
                type="number"
                min={1}
                max={60}
                step={1}
                required
                label="Inactivity Threshold (Days)"
                helperText="Triggers when no course activity for N+ days (default 7)."
                value={settings.risk_thresholds.inactiveDaysThreshold}
                error={fieldErrors.inactiveDaysThreshold}
                onChange={(e) =>
                  setSettings((prev) => ({
                    ...prev,
                    risk_thresholds: {
                      ...prev.risk_thresholds,
                      inactiveDaysThreshold: Number(e.target.value),
                    },
                  }))
                }
              />

              <Input
                type="number"
                min={0}
                max={100}
                step={1}
                required
                label="Inactivity Risk Points"
                helperText="Points added for prolonged inactivity (default 15)."
                value={settings.risk_thresholds.inactiveDaysPoints}
                error={fieldErrors.inactiveDaysPoints}
                onChange={(e) =>
                  setSettings((prev) => ({
                    ...prev,
                    risk_thresholds: {
                      ...prev.risk_thresholds,
                      inactiveDaysPoints: Number(e.target.value),
                    },
                  }))
                }
              />

              <Input
                type="number"
                min={0}
                max={100}
                step={1}
                required
                label="Low Assignment Avg Threshold (%)"
                helperText="Triggers below this graded assignment average (default 50%)."
                value={settings.risk_thresholds.lowAssignmentAverageThreshold}
                error={fieldErrors.lowAssignmentAverageThreshold}
                onChange={(e) =>
                  setSettings((prev) => ({
                    ...prev,
                    risk_thresholds: {
                      ...prev.risk_thresholds,
                      lowAssignmentAverageThreshold: Number(e.target.value),
                    },
                  }))
                }
              />

              <Input
                type="number"
                min={0}
                max={100}
                step={1}
                required
                label="Low Assignment Avg Risk Points"
                helperText="Points added when assignment average is low (default 15)."
                value={settings.risk_thresholds.lowAssignmentAveragePoints}
                error={fieldErrors.lowAssignmentAveragePoints}
                onChange={(e) =>
                  setSettings((prev) => ({
                    ...prev,
                    risk_thresholds: {
                      ...prev.risk_thresholds,
                      lowAssignmentAveragePoints: Number(e.target.value),
                    },
                  }))
                }
              />
            </div>
          </div>
        )}

        {/* TAB 4: REMINDER WINDOWS */}
        {activeTab === "reminder_windows" && (
          <div className="space-y-5">
            <div className="p-3.5 rounded-xl bg-surface-muted/60 border border-border text-xs text-muted flex items-start gap-2.5">
              <Info className="w-4 h-4 text-primary shrink-0 mt-0.5" />
              <p>
                Windows at or below <span className="font-mono font-semibold text-foreground">6h</span>{" "}
                automatically dispatch <strong className="text-foreground">URGENT</strong> in-app
                alerts and trigger email notifications. Longer windows send standard in-app reminders.
              </p>
            </div>

            <div className="flex flex-wrap gap-2.5">
              {settings.reminder_windows.windows.map((win) => {
                const isUrgent = parseWindowDurationMs(win) <= 6 * 60 * 60 * 1000;
                return (
                  <div
                    key={win}
                    className={cn(
                      "inline-flex items-center gap-2 px-3 py-1.5 rounded-xl border text-xs font-semibold",
                      isUrgent
                        ? "bg-rose-500/10 text-rose-700 dark:text-rose-300 border-rose-500/30"
                        : "bg-surface-muted text-foreground border-border"
                    )}
                  >
                    <span className="font-mono font-bold">{win}</span>
                    <span className="text-[10px] opacity-80">
                      {isUrgent ? "Urgent + Email" : "In-App"}
                    </span>
                    <button
                      type="button"
                      onClick={() => handleRemoveReminderWindow(win)}
                      aria-label={`Remove window ${win}`}
                      className="p-0.5 rounded hover:bg-black/10 dark:hover:bg-white/10 transition-colors"
                    >
                      <X className="w-3.5 h-3.5" />
                    </button>
                  </div>
                );
              })}
            </div>

            {fieldErrors.windows && (
              <p role="alert" className="text-xs text-danger font-medium">
                {fieldErrors.windows}
              </p>
            )}

            <div className="flex flex-col sm:flex-row items-stretch sm:items-end gap-3 max-w-md">
              <div className="flex-1">
                <Input
                  type="text"
                  label="Add Reminder Window"
                  placeholder="e.g. 12h, 2d, 30m"
                  helperText="Positive integer followed by d (days), h (hours), or m (minutes)."
                  value={newWindowInput}
                  error={newWindowError ?? undefined}
                  onChange={(e) => {
                    setNewWindowInput(e.target.value);
                    if (newWindowError) setNewWindowError(null);
                  }}
                  onKeyDown={(e) => {
                    if (e.key === "Enter") {
                      e.preventDefault();
                      handleAddReminderWindow();
                    }
                  }}
                />
              </div>
              <Button
                type="button"
                variant="secondary"
                onClick={handleAddReminderWindow}
                className="sm:mb-6"
              >
                <Plus className="w-4 h-4" />
                <span>Add Window</span>
              </Button>
            </div>
          </div>
        )}

        {/* TAB 5: INSTITUTION PROFILE */}
        {activeTab === "institution_profile" && (
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-5">
            <Input
              type="text"
              required
              label="Institution Name"
              value={settings.institution_profile.name}
              error={fieldErrors.name}
              onChange={(e) =>
                setSettings((prev) => ({
                  ...prev,
                  institution_profile: {
                    ...prev.institution_profile,
                    name: e.target.value,
                  },
                }))
              }
            />

            <Input
              type="text"
              required
              label="Institution Acronym"
              value={settings.institution_profile.acronym}
              error={fieldErrors.acronym}
              onChange={(e) =>
                setSettings((prev) => ({
                  ...prev,
                  institution_profile: {
                    ...prev.institution_profile,
                    acronym: e.target.value,
                  },
                }))
              }
            />

            <Input
              type="text"
              required
              label="Current Academic Term"
              placeholder="e.g. Even Term 2026"
              value={settings.institution_profile.currentTerm}
              error={fieldErrors.currentTerm}
              onChange={(e) =>
                setSettings((prev) => ({
                  ...prev,
                  institution_profile: {
                    ...prev.institution_profile,
                    currentTerm: e.target.value,
                  },
                }))
              }
            />

            <Input
              type="text"
              required
              label="Display Timezone (IANA)"
              placeholder="Asia/Dhaka"
              helperText="Standard IANA timezone identifier (e.g. Asia/Dhaka, UTC)."
              value={settings.institution_profile.timezone}
              error={fieldErrors.timezone}
              onChange={(e) =>
                setSettings((prev) => ({
                  ...prev,
                  institution_profile: {
                    ...prev.institution_profile,
                    timezone: e.target.value,
                  },
                }))
              }
            />
          </div>
        )}

        {/* Footer Actions */}
        <div className="pt-5 border-t border-border flex flex-col-reverse sm:flex-row sm:items-center sm:justify-between gap-3">
          <Button
            type="button"
            variant="secondary"
            disabled={isSaving || isResetting}
            onClick={() => setResetDialogOpen(true)}
          >
            <RotateCcw className="w-4 h-4" />
            <span>Reset {activeMeta.label} to Defaults</span>
          </Button>

          <Button type="submit" isLoading={isSaving} disabled={isResetting}>
            <Save className="w-4 h-4" />
            <span>Save {activeMeta.label}</span>
          </Button>
        </div>
      </form>

      <ConfirmDialog
        open={resetDialogOpen}
        onOpenChange={setResetDialogOpen}
        title={`Reset ${activeMeta.label}?`}
        description={`This will restore '${activeMeta.label}' to the built-in system defaults and log the change to the audit trail.`}
        confirmLabel="Reset to Defaults"
        isDestructive={true}
        isLoading={isResetting}
        onConfirm={handleConfirmReset}
      />
    </div>
  );
}
