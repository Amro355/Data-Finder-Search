import React, { useState } from "react";
import {
  CheckCircle2,
  Pencil,
  Trash2,
  Merge,
  Plus,
  X,
  ChevronDown,
  ChevronUp,
  AlertTriangle,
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

function ImageThumb({ file, selected, onClick }: { file: File; selected?: boolean; onClick?: () => void }) {
  const [url] = useState(() => URL.createObjectURL(file));
  return (
    <div
      onClick={onClick}
      className={`relative aspect-square rounded-lg overflow-hidden border-2 transition-all
        ${onClick ? "cursor-pointer" : ""}
        ${selected ? "border-primary ring-2 ring-primary/30" : "border-transparent"}`}
    >
      <img src={url} alt="" className="w-full h-full object-cover" />
      {selected && (
        <div className="absolute inset-0 bg-primary/20 flex items-center justify-center">
          <CheckCircle2 className="w-5 h-5 text-primary drop-shadow" />
        </div>
      )}
    </div>
  );
}

interface GroupCardProps {
  group: SmartGroup;
  groupIdx: number;
  allImages: File[];
  totalGroups: number;
  onRename: (name: string) => void;
  onDelete: () => void;
  onMergeWith: (targetIdx: number) => void;
  onSplitImage: (imageIdx: number) => void;
}

function GroupCard({
  group,
  groupIdx,
  allImages,
  totalGroups,
  onRename,
  onDelete,
  onMergeWith,
  onSplitImage,
}: GroupCardProps) {
  const [editing, setEditing] = useState(false);
  const [nameVal, setNameVal] = useState(group.suggestedName);
  const [showMerge, setShowMerge] = useState(false);
  const [showSplit, setShowSplit] = useState(false);
  const [selectedForSplit, setSelectedForSplit] = useState<Set<number>>(new Set());

  const commitRename = () => {
    if (nameVal.trim()) onRename(nameVal.trim());
    setEditing(false);
  };

  const toggleSplitSelect = (imgIdx: number) => {
    setSelectedForSplit((prev) => {
      const next = new Set(prev);
      if (next.has(imgIdx)) next.delete(imgIdx);
      else next.add(imgIdx);
      return next;
    });
  };

  const commitSplit = () => {
    selectedForSplit.forEach((imgIdx) => onSplitImage(imgIdx));
    setSelectedForSplit(new Set());
    setShowSplit(false);
  };

  return (
    <div className="rounded-2xl border bg-card shadow-sm overflow-hidden">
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
          {group.imageIndices.length > 1 && (
            <button
              onClick={() => { setShowSplit(!showSplit); setShowMerge(false); }}
              className={`p-1 rounded hover:bg-muted transition-colors ${showSplit ? "text-primary" : "text-muted-foreground hover:text-foreground"}`}
              title="فصل صور"
            >
              <X className="w-3.5 h-3.5" />
            </button>
          )}
          {totalGroups > 1 && (
            <button
              onClick={() => { setShowMerge(!showMerge); setShowSplit(false); }}
              className={`p-1 rounded hover:bg-muted transition-colors ${showMerge ? "text-primary" : "text-muted-foreground hover:text-foreground"}`}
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
              selected={showSplit && selectedForSplit.has(imgIdx)}
              onClick={showSplit ? () => toggleSplitSelect(imgIdx) : undefined}
            />
          ))}
        </div>
      </div>

      {/* Split mode toolbar */}
      {showSplit && (
        <div className="px-3 pb-3 space-y-1.5">
          <p className="text-xs text-muted-foreground">اختر الصور التي تريد فصلها كمنتجات منفردة</p>
          <div className="flex gap-2">
            <Button
              size="sm"
              onClick={commitSplit}
              disabled={selectedForSplit.size === 0}
              className="gap-1 h-7 text-xs"
            >
              <Plus className="w-3 h-3" />
              فصل {selectedForSplit.size > 0 ? `(${selectedForSplit.size})` : ""}
            </Button>
            <Button size="sm" variant="ghost" className="h-7 text-xs" onClick={() => { setShowSplit(false); setSelectedForSplit(new Set()); }}>
              إلغاء
            </Button>
          </div>
        </div>
      )}

      {/* Merge mode toolbar */}
      {showMerge && (
        <div className="px-3 pb-3 space-y-1.5">
          <p className="text-xs text-muted-foreground">اختر المجموعة التي تريد الدمج معها</p>
          <div className="flex flex-wrap gap-1.5">
            {Array.from({ length: totalGroups }, (_, i) => i)
              .filter((i) => i !== groupIdx)
              .map((i) => (
                <Button
                  key={i}
                  size="sm"
                  variant="outline"
                  className="h-7 text-xs px-2"
                  onClick={() => { onMergeWith(i); setShowMerge(false); }}
                >
                  مجموعة {i + 1}
                </Button>
              ))}
            <Button size="sm" variant="ghost" className="h-7 text-xs" onClick={() => setShowMerge(false)}>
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

      // Split into subgroups of max 8 — never drop images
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

      // Build result: iterate once, replace toIdx with subgroups, skip fromIdx
      const result: SmartGroup[] = [];
      for (let i = 0; i < prev.length; i++) {
        if (i === fromIdx) continue;          // remove the source group
        if (i === toIdx) {
          result.push(...subGroups);           // replace target with merged subgroups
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

      {/* Groups grid */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4 gap-4">
        {groups.map((group, idx) => (
          <GroupCard
            key={`${idx}-${group.imageIndices.join(",")}`}
            group={group}
            groupIdx={idx}
            allImages={allImages}
            totalGroups={groups.length}
            onRename={(name) => renameGroup(idx, name)}
            onDelete={() => deleteGroup(idx)}
            onMergeWith={(targetIdx) => mergeGroups(idx, targetIdx)}
            onSplitImage={(imgIdx) => splitImage(idx, imgIdx)}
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
