import React, { useState } from "react";
import {
  CheckCircle2,
  Pencil,
  Trash2,
  Merge,
  Plus,
  X,
  AlertTriangle,
  ArrowRightLeft,
} from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { SmartGroup } from "@/types/trendyol";

interface GroupingPreviewProps {
  groups: SmartGroup[];
  allImages: File[];
  truncated?: boolean;
  totalImages: number;
  onConfirm: (groups: SmartGroup[]) => void;
  onCancel: () => void;
}

function ImageThumb({
  file,
  selected,
  moveMode,
  onClick,
}: {
  file: File;
  selected?: boolean;
  moveMode?: boolean;
  onClick?: () => void;
}) {
  const [url] = useState(() => URL.createObjectURL(file));
  return (
    <div
      onClick={onClick}
      className={`relative aspect-square rounded-lg overflow-hidden border-2 transition-all
        ${onClick ? "cursor-pointer" : ""}
        ${selected && moveMode ? "border-blue-500 ring-2 ring-blue-400/40" : ""}
        ${selected && !moveMode ? "border-primary ring-2 ring-primary/30" : ""}
        ${!selected ? "border-transparent" : ""}`}
    >
      <img src={url} alt="" className="w-full h-full object-cover" />
      {selected && (
        <div className={`absolute inset-0 flex items-center justify-center ${moveMode ? "bg-blue-500/20" : "bg-primary/20"}`}>
          <CheckCircle2 className={`w-5 h-5 drop-shadow ${moveMode ? "text-blue-500" : "text-primary"}`} />
        </div>
      )}
    </div>
  );
}

type ActiveMode = "none" | "split" | "merge" | "move";

interface GroupCardProps {
  group: SmartGroup;
  groupIdx: number;
  allImages: File[];
  totalGroups: number;
  groupNames: string[];
  onRename: (name: string) => void;
  onDelete: () => void;
  onMergeWith: (targetIdx: number) => void;
  onSplitImage: (imageIdx: number) => void;
  onMoveImages: (imageIndices: number[], toGroupIdx: number) => void;
}

function GroupCard({
  group,
  groupIdx,
  allImages,
  totalGroups,
  groupNames,
  onRename,
  onDelete,
  onMergeWith,
  onSplitImage,
  onMoveImages,
}: GroupCardProps) {
  const [editing, setEditing] = useState(false);
  const [nameVal, setNameVal] = useState(group.suggestedName);
  const [activeMode, setActiveMode] = useState<ActiveMode>("none");
  const [selectedImages, setSelectedImages] = useState<Set<number>>(new Set());

  const commitRename = () => {
    if (nameVal.trim()) onRename(nameVal.trim());
    setEditing(false);
  };

  const toggleSelect = (imgIdx: number) => {
    setSelectedImages((prev) => {
      const next = new Set(prev);
      if (next.has(imgIdx)) next.delete(imgIdx);
      else next.add(imgIdx);
      return next;
    });
  };

  const enterMode = (mode: ActiveMode) => {
    setActiveMode((prev) => (prev === mode ? "none" : mode));
    setSelectedImages(new Set());
  };

  const cancelMode = () => {
    setActiveMode("none");
    setSelectedImages(new Set());
  };

  const commitSplit = () => {
    selectedImages.forEach((imgIdx) => onSplitImage(imgIdx));
    cancelMode();
  };

  const commitMove = (toGroupIdx: number) => {
    if (selectedImages.size === 0) return;
    onMoveImages([...selectedImages], toGroupIdx);
    cancelMode();
  };

  const selectAll = () =>
    setSelectedImages(new Set(group.imageIndices));

  const otherGroups = Array.from({ length: totalGroups }, (_, i) => i).filter(
    (i) => i !== groupIdx,
  );

  return (
    <div className={`rounded-2xl border bg-card shadow-sm overflow-hidden transition-all
      ${activeMode === "move" ? "ring-2 ring-blue-400/50 border-blue-200" : ""}
      ${activeMode === "split" ? "ring-2 ring-primary/30" : ""}
    `}>
      {/* Header */}
      <div className="flex items-center gap-2 p-3 border-b bg-muted/30">
        <span className="w-6 h-6 rounded-full bg-[#FF6000] text-white text-xs font-bold flex items-center justify-center shrink-0">
          {groupIdx + 1}
        </span>

        {editing ? (
          <div className="flex-1 flex gap-1">
            <Input
              value={nameVal}
              onChange={(e) => setNameVal(e.target.value)}
              className="h-7 text-sm"
              autoFocus
              onKeyDown={(e) => e.key === "Enter" && commitRename()}
            />
            <Button size="sm" className="h-7 px-2" onClick={commitRename}>✓</Button>
            <Button size="sm" variant="ghost" className="h-7 px-2" onClick={() => { setNameVal(group.suggestedName); setEditing(false); }}>✕</Button>
          </div>
        ) : (
          <span className="flex-1 font-semibold text-sm truncate">{group.suggestedName}</span>
        )}

        <span className="text-xs text-muted-foreground shrink-0">{group.imageIndices.length} صورة</span>

        <div className="flex items-center gap-1 shrink-0">
          <button
            onClick={() => setEditing(true)}
            className="p-1 rounded hover:bg-muted transition-colors text-muted-foreground hover:text-foreground"
            title="تعديل الاسم"
          >
            <Pencil className="w-3.5 h-3.5" />
          </button>

          {/* Move button */}
          {totalGroups > 1 && (
            <button
              onClick={() => enterMode("move")}
              className={`p-1 rounded hover:bg-muted transition-colors ${activeMode === "move" ? "text-blue-500 bg-blue-50" : "text-muted-foreground hover:text-foreground"}`}
              title="نقل صور إلى مجموعة أخرى"
            >
              <ArrowRightLeft className="w-3.5 h-3.5" />
            </button>
          )}

          {/* Split button */}
          {group.imageIndices.length > 1 && (
            <button
              onClick={() => enterMode("split")}
              className={`p-1 rounded hover:bg-muted transition-colors ${activeMode === "split" ? "text-primary bg-primary/10" : "text-muted-foreground hover:text-foreground"}`}
              title="فصل صور كمنتجات منفردة"
            >
              <X className="w-3.5 h-3.5" />
            </button>
          )}

          {/* Merge button */}
          {totalGroups > 1 && (
            <button
              onClick={() => enterMode("merge")}
              className={`p-1 rounded hover:bg-muted transition-colors ${activeMode === "merge" ? "text-primary bg-primary/10" : "text-muted-foreground hover:text-foreground"}`}
              title="دمج مع مجموعة"
            >
              <Merge className="w-3.5 h-3.5" />
            </button>
          )}

          <button
            onClick={onDelete}
            className="p-1 rounded hover:bg-destructive/10 transition-colors text-muted-foreground hover:text-destructive"
            title="حذف المجموعة"
          >
            <Trash2 className="w-3.5 h-3.5" />
          </button>
        </div>
      </div>

      {/* Images grid */}
      <div className="p-2">
        <div className={`grid gap-1.5 ${group.imageIndices.length === 1 ? "grid-cols-1" : group.imageIndices.length <= 4 ? "grid-cols-2" : "grid-cols-4"}`}>
          {group.imageIndices.map((imgIdx) => (
            <ImageThumb
              key={imgIdx}
              file={allImages[imgIdx]}
              selected={(activeMode === "split" || activeMode === "move") && selectedImages.has(imgIdx)}
              moveMode={activeMode === "move"}
              onClick={(activeMode === "split" || activeMode === "move") ? () => toggleSelect(imgIdx) : undefined}
            />
          ))}
        </div>
      </div>

      {/* Move mode toolbar */}
      {activeMode === "move" && (
        <div className="px-3 pb-3 space-y-2 border-t border-blue-100 bg-blue-50/50">
          <div className="flex items-center justify-between pt-2">
            <p className="text-xs font-medium text-blue-700">
              {selectedImages.size === 0
                ? "اختر الصور المراد نقلها"
                : `${selectedImages.size} صورة محددة — اختر المجموعة المستهدفة`}
            </p>
            <button
              onClick={selectAll}
              className="text-xs text-blue-600 hover:underline"
            >
              تحديد الكل
            </button>
          </div>

          {selectedImages.size > 0 && (
            <div className="space-y-1.5">
              <div className="flex flex-wrap gap-1.5">
                {otherGroups.map((i) => (
                  <Button
                    key={i}
                    size="sm"
                    variant="outline"
                    className="h-7 text-xs px-2 border-blue-300 text-blue-700 hover:bg-blue-100"
                    onClick={() => commitMove(i)}
                  >
                    → مجموعة {i + 1}
                    <span className="text-muted-foreground mr-1 text-[10px]">
                      ({groupNames[i]?.slice(0, 12)}{(groupNames[i]?.length ?? 0) > 12 ? "…" : ""})
                    </span>
                  </Button>
                ))}
              </div>
            </div>
          )}

          <Button
            size="sm"
            variant="ghost"
            className="h-7 text-xs text-muted-foreground"
            onClick={cancelMode}
          >
            إلغاء
          </Button>
        </div>
      )}

      {/* Split mode toolbar */}
      {activeMode === "split" && (
        <div className="px-3 pb-3 space-y-1.5 border-t bg-muted/20">
          <p className="text-xs text-muted-foreground pt-2">اختر الصور التي تريد فصلها كمنتجات منفردة</p>
          <div className="flex gap-2">
            <Button
              size="sm"
              onClick={commitSplit}
              disabled={selectedImages.size === 0}
              className="gap-1 h-7 text-xs"
            >
              <Plus className="w-3 h-3" />
              فصل {selectedImages.size > 0 ? `(${selectedImages.size})` : ""}
            </Button>
            <Button size="sm" variant="ghost" className="h-7 text-xs" onClick={cancelMode}>
              إلغاء
            </Button>
          </div>
        </div>
      )}

      {/* Merge mode toolbar */}
      {activeMode === "merge" && (
        <div className="px-3 pb-3 space-y-1.5 border-t bg-muted/20">
          <p className="text-xs text-muted-foreground pt-2">اختر المجموعة التي تريد الدمج معها</p>
          <div className="flex flex-wrap gap-1.5">
            {otherGroups.map((i) => (
              <Button
                key={i}
                size="sm"
                variant="outline"
                className="h-7 text-xs px-2"
                onClick={() => { onMergeWith(i); cancelMode(); }}
              >
                مجموعة {i + 1}
              </Button>
            ))}
            <Button size="sm" variant="ghost" className="h-7 text-xs" onClick={cancelMode}>
              إلغاء
            </Button>
          </div>
        </div>
      )}
    </div>
  );
}

export function GroupingPreview({
  groups: initialGroups,
  allImages,
  truncated,
  totalImages,
  onConfirm,
  onCancel,
}: GroupingPreviewProps) {
  const [groups, setGroups] = useState<SmartGroup[]>(initialGroups);

  const renameGroup = (idx: number, name: string) =>
    setGroups((prev) => prev.map((g, i) => (i === idx ? { ...g, suggestedName: name } : g)));

  const deleteGroup = (idx: number) =>
    setGroups((prev) => prev.filter((_, i) => i !== idx));

  const mergeGroups = (fromIdx: number, toIdx: number) => {
    setGroups((prev) => {
      if (fromIdx === toIdx) return prev;
      const from = prev[fromIdx];
      const to = prev[toIdx];
      if (!from || !to) return prev;

      const allIndices = [...to.imageIndices, ...from.imageIndices];

      const subGroups: SmartGroup[] = [];
      for (let s = 0; s < allIndices.length; s += 8) {
        subGroups.push({
          suggestedName:
            subGroups.length === 0
              ? to.suggestedName
              : `${to.suggestedName} (${subGroups.length + 1})`,
          imageIndices: allIndices.slice(s, s + 8),
        });
      }

      const result: SmartGroup[] = [];
      for (let i = 0; i < prev.length; i++) {
        if (i === fromIdx) continue;
        if (i === toIdx) {
          result.push(...subGroups);
        } else {
          result.push(prev[i]);
        }
      }
      return result;
    });
  };

  const splitImage = (groupIdx: number, imageIdx: number) => {
    setGroups((prev) => {
      const group = prev[groupIdx];
      if (group.imageIndices.length <= 1) return prev;
      const remaining = group.imageIndices.filter((i) => i !== imageIdx);
      const newGroup: SmartGroup = {
        suggestedName: `منتج ${imageIdx + 1}`,
        imageIndices: [imageIdx],
      };
      return [
        ...prev.slice(0, groupIdx),
        { ...group, imageIndices: remaining },
        ...prev.slice(groupIdx + 1),
        newGroup,
      ];
    });
  };

  /** Move selected images from one group to another */
  const moveImages = (fromGroupIdx: number, imageIndices: number[], toGroupIdx: number) => {
    setGroups((prev) => {
      if (fromGroupIdx === toGroupIdx || imageIndices.length === 0) return prev;
      const moveSet = new Set(imageIndices);

      const updated = prev.map((g, i) => {
        if (i === fromGroupIdx) {
          return { ...g, imageIndices: g.imageIndices.filter((idx) => !moveSet.has(idx)) };
        }
        if (i === toGroupIdx) {
          return { ...g, imageIndices: [...g.imageIndices, ...imageIndices] };
        }
        return g;
      });

      // Remove empty groups after move
      const nonEmpty = updated.filter((g) => g.imageIndices.length > 0);

      // Split any group that exceeds 8 images
      const final: SmartGroup[] = [];
      for (const g of nonEmpty) {
        for (let s = 0; s < g.imageIndices.length; s += 8) {
          final.push({
            suggestedName:
              s === 0 ? g.suggestedName : `${g.suggestedName} (${s / 8 + 1})`,
            imageIndices: g.imageIndices.slice(s, s + 8),
          });
        }
      }
      return final;
    });
  };

  const groupNames = groups.map((g) => g.suggestedName);

  return (
    <div className="space-y-5">
      {/* Summary */}
      <div className="flex items-center justify-between gap-3 flex-wrap">
        <div className="space-y-0.5">
          <p className="font-bold text-lg">
            اكتُشفت <span className="text-[#FF6000]">{groups.length}</span> مجموعة منتجات
          </p>
          <p className="text-sm text-muted-foreground">
            من أصل {totalImages} صورة · يمكنك تعديل المجموعات قبل الإضافة
          </p>
        </div>
        {truncated && (
          <div className="flex items-center gap-2 text-xs text-amber-700 bg-amber-50 border border-amber-200 px-3 py-1.5 rounded-full">
            <AlertTriangle className="w-3.5 h-3.5" />
            تم معالجة أول 1000 صورة فقط
          </div>
        )}
      </div>

      {/* Legend */}
      <div className="flex flex-wrap gap-3 text-xs text-muted-foreground bg-muted/30 rounded-xl px-4 py-2.5">
        <span className="flex items-center gap-1.5">
          <ArrowRightLeft className="w-3.5 h-3.5 text-blue-500" />
          نقل صور بين المجموعات
        </span>
        <span className="flex items-center gap-1.5">
          <X className="w-3.5 h-3.5 text-primary" />
          فصل صور كمنتجات منفردة
        </span>
        <span className="flex items-center gap-1.5">
          <Merge className="w-3.5 h-3.5 text-foreground" />
          دمج مجموعتين
        </span>
      </div>

      {/* Groups grid */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4 gap-4">
        {groups.map((group, idx) => (
          <GroupCard
            key={`${idx}-${group.imageIndices.join(",")}`}
            group={group}
            groupIdx={idx}
            allImages={allImages}
            totalGroups={groups.length}
            groupNames={groupNames}
            onRename={(name) => renameGroup(idx, name)}
            onDelete={() => deleteGroup(idx)}
            onMergeWith={(targetIdx) => mergeGroups(idx, targetIdx)}
            onSplitImage={(imgIdx) => splitImage(idx, imgIdx)}
            onMoveImages={(imgIndices, toIdx) => moveImages(idx, imgIndices, toIdx)}
          />
        ))}
      </div>

      {/* Confirm / Cancel */}
      <div className="flex items-center gap-3 pt-2 border-t">
        <Button
          onClick={() => onConfirm(groups)}
          disabled={groups.length === 0}
          size="lg"
          className="gap-2 rounded-full px-8 bg-[#FF6000] hover:bg-[#e55500] text-white shadow-lg shadow-orange-200"
        >
          <CheckCircle2 className="w-4 h-4" />
          إضافة {groups.length} مجموعة للتحليل
        </Button>
        <Button variant="ghost" onClick={onCancel}>
          إلغاء
        </Button>
      </div>
    </div>
  );
}
