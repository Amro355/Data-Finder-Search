import React, { useState, useMemo, useEffect, useCallback } from "react";
import { CheckCircle2, Plus, Trash2, Pencil, X, RotateCcw } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { SmartGroup } from "@/types/trendyol";

interface ManualGroupingViewProps {
  allImages: File[];
  onConfirm: (groups: SmartGroup[]) => void;
  onCancel: () => void;
}

const GROUP_COLORS = [
  { bg: "bg-orange-500", ring: "ring-orange-400", badge: "bg-orange-500", light: "bg-orange-50 border-orange-200" },
  { bg: "bg-blue-500", ring: "ring-blue-400", badge: "bg-blue-500", light: "bg-blue-50 border-blue-200" },
  { bg: "bg-emerald-500", ring: "ring-emerald-400", badge: "bg-emerald-500", light: "bg-emerald-50 border-emerald-200" },
  { bg: "bg-violet-500", ring: "ring-violet-400", badge: "bg-violet-500", light: "bg-violet-50 border-violet-200" },
  { bg: "bg-rose-500", ring: "ring-rose-400", badge: "bg-rose-500", light: "bg-rose-50 border-rose-200" },
  { bg: "bg-amber-500", ring: "ring-amber-400", badge: "bg-amber-500", light: "bg-amber-50 border-amber-200" },
  { bg: "bg-cyan-500", ring: "ring-cyan-400", badge: "bg-cyan-500", light: "bg-cyan-50 border-cyan-200" },
  { bg: "bg-pink-500", ring: "ring-pink-400", badge: "bg-pink-500", light: "bg-pink-50 border-pink-200" },
  { bg: "bg-teal-500", ring: "ring-teal-400", badge: "bg-teal-500", light: "bg-teal-50 border-teal-200" },
  { bg: "bg-indigo-500", ring: "ring-indigo-400", badge: "bg-indigo-500", light: "bg-indigo-50 border-indigo-200" },
];

function colorFor(groupIdx: number) {
  return GROUP_COLORS[groupIdx % GROUP_COLORS.length];
}

export function ManualGroupingView({ allImages, onConfirm, onCancel }: ManualGroupingViewProps) {
  const [groups, setGroups] = useState<{ name: string; indices: number[] }[]>([]);
  const [selected, setSelected] = useState<Set<number>>(new Set());
  const [editingIdx, setEditingIdx] = useState<number | null>(null);
  const [editingName, setEditingName] = useState("");

  // Create blob URLs once and revoke on unmount
  const blobUrls = useMemo(() => {
    return allImages.map((f) => URL.createObjectURL(f));
  }, [allImages]);

  useEffect(() => {
    return () => {
      blobUrls.forEach((u) => URL.revokeObjectURL(u));
    };
  }, [blobUrls]);

  // Map from imageIndex -> groupIndex (-1 = unassigned)
  const assignedMap = useMemo(() => {
    const m = new Map<number, number>();
    groups.forEach((g, gi) => g.indices.forEach((idx) => m.set(idx, gi)));
    return m;
  }, [groups]);

  const unassignedCount = allImages.filter((_, i) => !assignedMap.has(i)).length;

  const toggleSelect = useCallback((idx: number) => {
    setSelected((prev) => {
      const next = new Set(prev);
      if (next.has(idx)) next.delete(idx);
      else next.add(idx);
      return next;
    });
  }, []);

  const clearSelection = () => setSelected(new Set());

  const selectAll = () => setSelected(new Set(allImages.map((_, i) => i)));

  const selectUnassigned = () =>
    setSelected(new Set(allImages.map((_, i) => i).filter((i) => !assignedMap.has(i))));

  // Assign selected images to an existing group or a new one
  const assignTo = (groupIdx: number) => {
    if (selected.size === 0) return;
    const toAdd = [...selected];
    setGroups((prev) => {
      const updated = prev.map((g, gi) => ({
        ...g,
        indices: g.indices.filter((idx) => !selected.has(idx)), // remove from current group
      }));
      // Merge into target group (split at 8)
      const target = updated[groupIdx];
      const merged = [...target.indices, ...toAdd];
      const result = [...updated];
      // Replace target with potentially multiple subgroups if >8
      const subGroups: { name: string; indices: number[] }[] = [];
      for (let s = 0; s < merged.length; s += 8) {
        subGroups.push({
          name: s === 0 ? target.name : `${target.name} (${Math.floor(s / 8) + 1})`,
          indices: merged.slice(s, s + 8),
        });
      }
      result.splice(groupIdx, 1, ...subGroups);
      return result.filter((g) => g.indices.length > 0);
    });
    setSelected(new Set());
  };

  const createNewGroup = () => {
    if (selected.size === 0) return;
    const toAdd = [...selected];
    setGroups((prev) => {
      // Remove from all current groups
      const updated = prev.map((g) => ({
        ...g,
        indices: g.indices.filter((idx) => !selected.has(idx)),
      }));
      // Add new groups in chunks of 8
      const newGroups: { name: string; indices: number[] }[] = [];
      for (let s = 0; s < toAdd.length; s += 8) {
        const groupNum = updated.filter((g) => g.indices.length > 0).length + newGroups.length + 1;
        newGroups.push({ name: `مجموعة ${groupNum}`, indices: toAdd.slice(s, s + 8) });
      }
      return [...updated.filter((g) => g.indices.length > 0), ...newGroups];
    });
    setSelected(new Set());
  };

  const removeFromGroup = (groupIdx: number, imgIdx: number) => {
    setGroups((prev) =>
      prev
        .map((g, i) =>
          i === groupIdx ? { ...g, indices: g.indices.filter((x) => x !== imgIdx) } : g,
        )
        .filter((g) => g.indices.length > 0),
    );
  };

  const deleteGroup = (groupIdx: number) => {
    setGroups((prev) => prev.filter((_, i) => i !== groupIdx));
  };

  const startRename = (groupIdx: number) => {
    setEditingIdx(groupIdx);
    setEditingName(groups[groupIdx]?.name ?? "");
  };

  const commitRename = () => {
    if (editingIdx === null) return;
    if (editingName.trim()) {
      setGroups((prev) =>
        prev.map((g, i) => (i === editingIdx ? { ...g, name: editingName.trim() } : g)),
      );
    }
    setEditingIdx(null);
  };

  const handleConfirm = () => {
    // Filter only non-empty groups; unassigned images are silently ignored
    const smartGroups: SmartGroup[] = groups
      .filter((g) => g.indices.length > 0)
      .map((g) => ({ suggestedName: g.name, imageIndices: g.indices }));
    onConfirm(smartGroups);
  };

  const totalAssigned = allImages.length - unassignedCount;

  return (
    <div className="space-y-5" dir="rtl">
      {/* Header bar */}
      <div className="flex items-center justify-between gap-3 flex-wrap">
        <div>
          <p className="font-bold text-lg">فرز يدوي سريع</p>
          <p className="text-sm text-muted-foreground">
            {allImages.length} صورة ·{" "}
            <span className="text-emerald-600 font-medium">{totalAssigned} مُصنَّفة</span>
            {unassignedCount > 0 && (
              <> · <span className="text-amber-600 font-medium">{unassignedCount} غير مصنَّفة</span></>
            )}
          </p>
        </div>
        <div className="flex items-center gap-2">
          <Button variant="ghost" size="sm" onClick={onCancel}>
            إلغاء
          </Button>
          <Button
            onClick={handleConfirm}
            disabled={groups.length === 0}
            className="gap-2 rounded-full px-6 bg-[#FF6000] hover:bg-[#e55500] text-white"
          >
            <CheckCircle2 className="w-4 h-4" />
            إضافة {groups.length} مجموعة للتحليل
          </Button>
        </div>
      </div>

      {/* Quick-select shortcuts */}
      <div className="flex items-center gap-2 flex-wrap text-xs">
        <button
          onClick={selectAll}
          className="px-3 py-1 rounded-full border hover:bg-muted transition-colors"
        >
          تحديد الكل
        </button>
        <button
          onClick={selectUnassigned}
          className="px-3 py-1 rounded-full border hover:bg-muted transition-colors"
        >
          تحديد غير المُصنَّفة ({unassignedCount})
        </button>
        {selected.size > 0 && (
          <button
            onClick={clearSelection}
            className="px-3 py-1 rounded-full border border-muted-foreground/40 hover:bg-muted transition-colors flex items-center gap-1"
          >
            <X className="w-3 h-3" />
            إلغاء التحديد
          </button>
        )}
      </div>

      {/* Images grid */}
      <div className="rounded-2xl border bg-muted/20 p-3">
        <div className="grid grid-cols-6 sm:grid-cols-8 md:grid-cols-10 lg:grid-cols-12 xl:grid-cols-14 gap-1.5 max-h-[420px] overflow-y-auto">
          {allImages.map((file, idx) => {
            const groupIdx = assignedMap.get(idx);
            const isAssigned = groupIdx !== undefined;
            const isSelected = selected.has(idx);
            const color = isAssigned ? colorFor(groupIdx!) : null;

            return (
              <div
                key={idx}
                onClick={() => toggleSelect(idx)}
                className={`relative aspect-square rounded-lg overflow-hidden border-2 cursor-pointer transition-all select-none
                  ${isSelected ? `border-blue-500 ring-2 ring-blue-400/50 scale-[0.96]` : ""}
                  ${!isSelected && isAssigned ? `border-transparent` : ""}
                  ${!isSelected && !isAssigned ? "border-transparent opacity-90 hover:opacity-100" : ""}
                `}
              >
                <img
                  src={blobUrls[idx]}
                  alt=""
                  className="w-full h-full object-cover"
                  loading="lazy"
                />

                {/* Group color overlay */}
                {isAssigned && !isSelected && (
                  <div className={`absolute inset-0 ${color!.bg} opacity-10`} />
                )}

                {/* Selected overlay */}
                {isSelected && (
                  <div className="absolute inset-0 bg-blue-500/25 flex items-center justify-center">
                    <CheckCircle2 className="w-4 h-4 text-blue-600 drop-shadow" />
                  </div>
                )}

                {/* Group badge */}
                {isAssigned && (
                  <div
                    className={`absolute top-0.5 right-0.5 w-4 h-4 rounded-full ${color!.badge} text-white text-[9px] font-bold flex items-center justify-center shadow`}
                  >
                    {(groupIdx! + 1) % 100}
                  </div>
                )}
              </div>
            );
          })}
        </div>
      </div>

      {/* Sticky action toolbar (visible when images selected) */}
      {selected.size > 0 && (
        <div className="sticky bottom-4 z-10">
          <div className="rounded-2xl border bg-background/95 backdrop-blur-sm shadow-2xl shadow-black/10 px-4 py-3 flex flex-wrap items-center gap-2">
            <span className="text-sm font-semibold text-blue-600 shrink-0">
              {selected.size} صورة محددة →
            </span>

            {/* New group button */}
            <Button
              size="sm"
              onClick={createNewGroup}
              className="gap-1.5 rounded-full bg-[#FF6000] hover:bg-[#e55500] text-white h-8 px-4 shrink-0"
            >
              <Plus className="w-3.5 h-3.5" />
              مجموعة جديدة
            </Button>

            {/* Existing group chips */}
            {groups.map((g, gi) => {
              const c = colorFor(gi);
              return (
                <button
                  key={gi}
                  onClick={() => assignTo(gi)}
                  className={`flex items-center gap-1.5 h-8 px-3 rounded-full border text-xs font-medium transition-all hover:scale-105 ${c.light}`}
                >
                  <span className={`w-3 h-3 rounded-full ${c.badge} shrink-0`} />
                  {g.name.slice(0, 14)}{g.name.length > 14 ? "…" : ""}
                  <span className="text-muted-foreground">({g.indices.length})</span>
                </button>
              );
            })}
          </div>
        </div>
      )}

      {/* Groups panel */}
      {groups.length > 0 && (
        <div className="space-y-3">
          <p className="text-sm font-semibold text-muted-foreground">المجموعات المُنشأة ({groups.length})</p>
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4 gap-3">
            {groups.map((g, gi) => {
              const c = colorFor(gi);
              return (
                <div
                  key={gi}
                  className={`rounded-xl border ${c.light} overflow-hidden`}
                >
                  {/* Group header */}
                  <div className="flex items-center gap-2 px-3 py-2 border-b border-current/10">
                    <span className={`w-5 h-5 rounded-full ${c.badge} text-white text-[10px] font-bold flex items-center justify-center shrink-0`}>
                      {gi + 1}
                    </span>

                    {editingIdx === gi ? (
                      <div className="flex-1 flex gap-1">
                        <Input
                          value={editingName}
                          onChange={(e) => setEditingName(e.target.value)}
                          className="h-6 text-xs px-2"
                          autoFocus
                          onKeyDown={(e) => e.key === "Enter" && commitRename()}
                        />
                        <button onClick={commitRename} className="text-xs text-emerald-600 font-bold px-1">✓</button>
                        <button onClick={() => setEditingIdx(null)} className="text-xs text-muted-foreground px-1">✕</button>
                      </div>
                    ) : (
                      <span className="flex-1 text-xs font-semibold truncate">{g.name}</span>
                    )}

                    <span className="text-xs text-muted-foreground shrink-0">{g.indices.length}/8</span>

                    <button
                      onClick={() => startRename(gi)}
                      className="p-0.5 rounded hover:bg-black/10 transition-colors text-muted-foreground"
                    >
                      <Pencil className="w-3 h-3" />
                    </button>
                    <button
                      onClick={() => deleteGroup(gi)}
                      className="p-0.5 rounded hover:bg-red-100 transition-colors text-muted-foreground hover:text-red-500"
                    >
                      <Trash2 className="w-3 h-3" />
                    </button>
                  </div>

                  {/* Image strip */}
                  <div className="p-2">
                    <div className={`grid gap-1 ${g.indices.length <= 4 ? "grid-cols-4" : "grid-cols-8"}`}>
                      {g.indices.map((imgIdx) => (
                        <div key={imgIdx} className="relative aspect-square group/thumb rounded overflow-hidden">
                          <img
                            src={blobUrls[imgIdx]}
                            alt=""
                            className="w-full h-full object-cover"
                            loading="lazy"
                          />
                          <button
                            onClick={() => removeFromGroup(gi, imgIdx)}
                            className="absolute inset-0 bg-black/50 opacity-0 group-hover/thumb:opacity-100 transition-opacity flex items-center justify-center"
                            title="إزالة"
                          >
                            <X className="w-3 h-3 text-white" />
                          </button>
                        </div>
                      ))}
                      {/* Empty slots */}
                      {Array.from({ length: Math.max(0, 4 - g.indices.length) }).map((_, pi) => (
                        <div key={`p-${pi}`} className="aspect-square rounded border-2 border-dashed border-current/20" />
                      ))}
                    </div>
                  </div>
                </div>
              );
            })}
          </div>
        </div>
      )}

      {/* Empty state hint */}
      {groups.length === 0 && (
        <div className="rounded-2xl border-2 border-dashed border-muted-foreground/20 py-10 text-center text-muted-foreground">
          <p className="font-medium">حدد صوراً من الشبكة أعلاه ثم اضغط "مجموعة جديدة"</p>
          <p className="text-sm mt-1">أو انقر "تحديد الكل" لبدء الفرز بسرعة</p>
        </div>
      )}
    </div>
  );
}
