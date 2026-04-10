import React, { useState, useEffect } from "react";
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
  DialogDescription,
} from "@/components/ui/dialog";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import {
  Upload,
  Settings,
  CheckCircle2,
  XCircle,
  Loader2,
  ExternalLink,
  AlertCircle,
  ChevronDown,
  ChevronUp,
} from "lucide-react";
import { ProductGroup, TrendyolCredentials, PublishResult } from "@/types/trendyol";

const CREDS_KEY = "trendyol_creds";

function loadCreds(): TrendyolCredentials | null {
  try {
    const raw = localStorage.getItem(CREDS_KEY);
    if (!raw) return null;
    return JSON.parse(raw);
  } catch {
    return null;
  }
}

function saveCreds(creds: TrendyolCredentials) {
  localStorage.setItem(CREDS_KEY, JSON.stringify(creds));
}

interface SettingsDialogProps {
  open: boolean;
  onOpenChange: (v: boolean) => void;
  onSave: (creds: TrendyolCredentials) => void;
  initial?: TrendyolCredentials | null;
}

function SettingsDialog({ open, onOpenChange, onSave, initial }: SettingsDialogProps) {
  const [form, setForm] = useState<TrendyolCredentials>({
    supplierId: initial?.supplierId ?? "",
    apiKey: initial?.apiKey ?? "",
    apiSecret: initial?.apiSecret ?? "",
    integrationRef: initial?.integrationRef ?? "",
  });

  useEffect(() => {
    if (open && initial) setForm(initial);
  }, [open, initial]);

  const handleSave = () => {
    if (!form.supplierId || !form.apiKey || !form.apiSecret || !form.integrationRef) return;
    saveCreds(form);
    onSave(form);
    onOpenChange(false);
  };

  const isValid = form.supplierId && form.apiKey && form.apiSecret && form.integrationRef;

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-w-md" dir="rtl">
        <DialogHeader>
          <DialogTitle className="text-right">إعدادات Trendyol API</DialogTitle>
          <DialogDescription className="text-right text-sm text-muted-foreground">
            أدخل بيانات الاتصال الخاصة بك من لوحة تحكم Trendyol Seller. تُحفظ محلياً في المتصفح.
          </DialogDescription>
        </DialogHeader>

        <div className="space-y-4 pt-2">
          <div className="space-y-1.5">
            <Label htmlFor="supplierId">Supplier ID</Label>
            <Input
              id="supplierId"
              value={form.supplierId}
              onChange={e => setForm(f => ({ ...f, supplierId: e.target.value }))}
              placeholder="مثال: 1243788"
              dir="ltr"
            />
          </div>
          <div className="space-y-1.5">
            <Label htmlFor="integrationRef">Integration Reference (رقم المرجع)</Label>
            <Input
              id="integrationRef"
              value={form.integrationRef}
              onChange={e => setForm(f => ({ ...f, integrationRef: e.target.value }))}
              placeholder="596ef157-cb6c-47e0-a023-..."
              dir="ltr"
            />
          </div>
          <div className="space-y-1.5">
            <Label htmlFor="apiKey">API Key</Label>
            <Input
              id="apiKey"
              value={form.apiKey}
              onChange={e => setForm(f => ({ ...f, apiKey: e.target.value }))}
              placeholder="COlDJpzHby..."
              dir="ltr"
            />
          </div>
          <div className="space-y-1.5">
            <Label htmlFor="apiSecret">API Secret</Label>
            <Input
              id="apiSecret"
              type="password"
              value={form.apiSecret}
              onChange={e => setForm(f => ({ ...f, apiSecret: e.target.value }))}
              placeholder="••••••••••••"
              dir="ltr"
            />
          </div>
          <Button onClick={handleSave} disabled={!isValid} className="w-full">
            حفظ بيانات الاتصال
          </Button>
        </div>
      </DialogContent>
    </Dialog>
  );
}

interface PublishStatusRowProps {
  group: ProductGroup;
}

function PublishStatusRow({ group }: PublishStatusRowProps) {
  const [expanded, setExpanded] = useState(false);
  const title = group.data?.title ?? group.name ?? "منتج";
  const ps = group.publishStatus;
  const pr = group.publishResult;

  return (
    <div className={`flex flex-col rounded-xl border px-4 py-3 gap-2 text-sm transition-colors ${
      ps === "success" ? "bg-green-50 border-green-200"
      : ps === "error" ? "bg-red-50 border-red-200"
      : "bg-muted/40 border-muted"
    }`}>
      <div className="flex items-center gap-3">
        {ps === "uploading" && <Loader2 className="w-4 h-4 animate-spin text-primary shrink-0" />}
        {ps === "success" && <CheckCircle2 className="w-4 h-4 text-green-600 shrink-0" />}
        {ps === "error" && <XCircle className="w-4 h-4 text-red-500 shrink-0" />}
        {!ps && <div className="w-4 h-4 rounded-full border-2 border-muted-foreground/30 shrink-0" />}

        <span className="font-medium flex-1 truncate">{title}</span>

        {ps === "uploading" && <span className="text-xs text-muted-foreground">جاري الرفع...</span>}
        {ps === "success" && pr?.batchRequestId && (
          <div className="flex items-center gap-2">
            <span className="text-xs text-green-700 font-mono">{pr.batchRequestId}</span>
            <a
              href={`https://partner.trendyol.com/product/list`}
              target="_blank"
              rel="noopener noreferrer"
              className="text-green-600 hover:text-green-800"
            >
              <ExternalLink className="w-3.5 h-3.5" />
            </a>
          </div>
        )}
        {ps === "error" && (
          <button
            onClick={() => setExpanded(v => !v)}
            className="text-red-500 hover:text-red-700 flex items-center gap-1 text-xs"
          >
            تفاصيل {expanded ? <ChevronUp className="w-3 h-3" /> : <ChevronDown className="w-3 h-3" />}
          </button>
        )}
      </div>

      {ps === "error" && expanded && (
        <div className="text-xs text-red-600 bg-red-100/50 rounded-lg px-3 py-2 font-mono break-all">
          {pr?.error ?? "خطأ غير معروف"}
          {!!pr?.details && (
            <pre className="mt-1 whitespace-pre-wrap opacity-70">{JSON.stringify(pr.details, null, 2).slice(0, 500)}</pre>
          )}
        </div>
      )}

      {ps === "success" && pr?.imagesUploaded !== undefined && (
        <div className="text-xs text-green-700">
          تم رفع {pr.imagesUploaded} صورة · تمت إضافة المنتج بنجاح
        </div>
      )}
    </div>
  );
}

interface TrendyolPublisherProps {
  groups: ProductGroup[];
  onStartPublish: (creds: TrendyolCredentials) => void;
  publishing: boolean;
}

export function TrendyolPublisher({ groups, onStartPublish, publishing }: TrendyolPublisherProps) {
  const [settingsOpen, setSettingsOpen] = useState(false);
  const [creds, setCreds] = useState<TrendyolCredentials | null>(loadCreds);

  const completedGroups = groups.filter(g => g.status === "done" && g.data);
  const publishingGroups = groups.filter(g => g.publishStatus);

  const handlePublishClick = () => {
    if (!creds) {
      setSettingsOpen(true);
    } else {
      onStartPublish(creds);
    }
  };

  const handleCredsUpdate = (newCreds: TrendyolCredentials) => {
    setCreds(newCreds);
    onStartPublish(newCreds);
  };

  const successCount = groups.filter(g => g.publishStatus === "success").length;
  const errorCount = groups.filter(g => g.publishStatus === "error").length;

  return (
    <section className="space-y-4">
      <div className="flex items-center justify-between gap-3 flex-wrap">
        <div className="flex items-center gap-3">
          <span className="flex items-center justify-center w-8 h-8 rounded-full bg-[#FF6000] text-white font-bold font-display text-sm">
            <Upload className="w-4 h-4" />
          </span>
          <h3 className="text-xl font-bold">الرفع المباشر على Trendyol</h3>
        </div>

        <div className="flex items-center gap-2">
          <Button
            size="sm"
            variant="ghost"
            onClick={() => setSettingsOpen(true)}
            className="gap-1.5 text-xs"
          >
            <Settings className="w-3.5 h-3.5" />
            {creds ? "تعديل الإعدادات" : "إعداد الاتصال"}
          </Button>

          <Button
            onClick={handlePublishClick}
            disabled={publishing || completedGroups.length === 0}
            className="gap-2 rounded-full px-6 h-10 bg-[#FF6000] hover:bg-[#e55500] text-white shadow-lg shadow-orange-200 hover:-translate-y-0.5 transition-all"
          >
            {publishing ? (
              <><Loader2 className="w-4 h-4 animate-spin" />جاري الرفع...</>
            ) : (
              <><Upload className="w-4 h-4" />رفع {completedGroups.length} منتج على Trendyol</>
            )}
          </Button>
        </div>
      </div>

      {!creds && (
        <div className="flex items-center gap-2 p-3 rounded-xl bg-amber-50 border border-amber-200 text-sm text-amber-800">
          <AlertCircle className="w-4 h-4 shrink-0" />
          <span>يجب إدخال بيانات Trendyol API أولاً. انقر على "إعداد الاتصال".</span>
        </div>
      )}

      {creds && (
        <div className="flex items-center gap-2 p-3 rounded-xl bg-green-50 border border-green-200 text-sm text-green-800">
          <CheckCircle2 className="w-4 h-4 shrink-0" />
          <span>بيانات الاتصال محفوظة · Supplier ID: {creds.supplierId}</span>
        </div>
      )}

      {publishingGroups.length > 0 && (
        <div className="space-y-2">
          {successCount + errorCount > 0 && (
            <div className="flex items-center gap-4 text-sm font-medium">
              {successCount > 0 && <span className="text-green-700">✓ {successCount} منتج نجح</span>}
              {errorCount > 0 && <span className="text-red-600">✗ {errorCount} منتج فشل</span>}
            </div>
          )}
          <div className="space-y-2">
            {groups.filter(g => g.publishStatus).map(group => (
              <PublishStatusRow key={group.id} group={group} />
            ))}
          </div>
        </div>
      )}

      <SettingsDialog
        open={settingsOpen}
        onOpenChange={setSettingsOpen}
        onSave={handleCredsUpdate}
        initial={creds}
      />
    </section>
  );
}
