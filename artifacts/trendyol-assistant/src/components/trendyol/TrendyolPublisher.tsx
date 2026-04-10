import React, { useState } from "react";
import { Button } from "@/components/ui/button";
import {
  Upload,
  CheckCircle2,
  XCircle,
  Loader2,
  ExternalLink,
  ChevronDown,
  ChevronUp,
  Settings2,
  KeyRound,
  Save,
  Download,
  Terminal,
  Copy,
  AlertTriangle,
} from "lucide-react";
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
  DialogDescription,
} from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { ProductGroup } from "@/types/trendyol";

export interface CredentialsStatus {
  configured: boolean;
  supplierId: string | null;
}

interface SettingsDialogProps {
  open: boolean;
  onOpenChange: (v: boolean) => void;
  onSaved: (status: CredentialsStatus) => void;
}

function SettingsDialog({ open, onOpenChange, onSaved }: SettingsDialogProps) {
  const [form, setForm] = useState({ supplierId: "", apiKey: "", apiSecret: "", integrationRef: "" });
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const handleSave = async () => {
    if (!form.supplierId || !form.apiKey || !form.apiSecret || !form.integrationRef) {
      setError("جميع الحقول مطلوبة");
      return;
    }
    setSaving(true);
    setError(null);
    try {
      const res = await fetch("/api/trendyol/credentials", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(form),
      });
      const data = await res.json() as { supplierId?: string; configured?: boolean; error?: string };
      if (!res.ok) { setError(data.error ?? "فشل الحفظ"); return; }
      onSaved({ configured: true, supplierId: data.supplierId ?? form.supplierId });
      onOpenChange(false);
      setForm({ supplierId: "", apiKey: "", apiSecret: "", integrationRef: "" });
    } catch (e) {
      setError((e as Error).message);
    } finally {
      setSaving(false);
    }
  };

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-w-md" dir="rtl">
        <DialogHeader>
          <DialogTitle className="flex items-center gap-2">
            <KeyRound className="w-5 h-5" /> إعدادات Trendyol API
          </DialogTitle>
          <DialogDescription>
            أدخل بيانات الاتصال بـ Trendyol Seller API مرة واحدة وسيتم تخزينها بأمان.
          </DialogDescription>
        </DialogHeader>
        <div className="space-y-4 mt-2">
          <div className="space-y-1.5">
            <Label htmlFor="supplierId">Supplier ID</Label>
            <Input id="supplierId" placeholder="1234567" value={form.supplierId}
              onChange={e => setForm(p => ({ ...p, supplierId: e.target.value }))} />
          </div>
          <div className="space-y-1.5">
            <Label htmlFor="apiKey">API Key</Label>
            <Input id="apiKey" placeholder="xxxxxxxxxxxxxxxx" value={form.apiKey}
              onChange={e => setForm(p => ({ ...p, apiKey: e.target.value }))} />
          </div>
          <div className="space-y-1.5">
            <Label htmlFor="apiSecret">API Secret</Label>
            <Input id="apiSecret" type="password" placeholder="xxxxxxxxxxxxxxxx" value={form.apiSecret}
              onChange={e => setForm(p => ({ ...p, apiSecret: e.target.value }))} />
          </div>
          <div className="space-y-1.5">
            <Label htmlFor="integrationRef">Integration Reference</Label>
            <Input id="integrationRef" placeholder="xxxxxxxx-xxxx-xxxx-xxxx-xxxxxxxxxxxx" value={form.integrationRef}
              onChange={e => setForm(p => ({ ...p, integrationRef: e.target.value }))} />
          </div>
          {error && <p className="text-sm text-destructive">{error}</p>}
          <Button onClick={handleSave} disabled={saving} className="w-full gap-2">
            {saving ? <Loader2 className="w-4 h-4 animate-spin" /> : <Save className="w-4 h-4" />}
            حفظ البيانات
          </Button>
        </div>
      </DialogContent>
    </Dialog>
  );
}

interface PublishStatusRowProps { group: ProductGroup }

function PublishStatusRow({ group }: PublishStatusRowProps) {
  const [expanded, setExpanded] = useState(false);
  const pr = group.publishResult;
  const isCloudflare = pr?.error?.includes("Cloudflare");

  return (
    <div className={`rounded-xl border p-3 text-sm ${
      group.publishStatus === "success" ? "border-green-200 bg-green-50" :
      group.publishStatus === "error" ? "border-red-200 bg-red-50" :
      "border-muted bg-muted/30"
    }`}>
      <div className="flex items-center justify-between gap-2">
        <div className="flex items-center gap-2 min-w-0">
          {group.publishStatus === "uploading" && <Loader2 className="w-4 h-4 animate-spin text-muted-foreground shrink-0" />}
          {group.publishStatus === "success" && <CheckCircle2 className="w-4 h-4 text-green-600 shrink-0" />}
          {group.publishStatus === "error" && <XCircle className="w-4 h-4 text-red-500 shrink-0" />}
          <span className="font-medium truncate">{group.data?.title ?? group.name}</span>
        </div>
        {pr && (
          <button onClick={() => setExpanded(v => !v)} className="shrink-0 text-muted-foreground hover:text-foreground">
            {expanded ? <ChevronUp className="w-4 h-4" /> : <ChevronDown className="w-4 h-4" />}
          </button>
        )}
      </div>

      {expanded && pr && (
        <div className="mt-2 space-y-1.5 text-xs border-t pt-2">
          {pr.error && (
            <p className={`${isCloudflare ? "text-amber-700" : "text-red-700"} font-medium`}>
              {isCloudflare ? "⚠ " : "✗ "}{pr.error}
            </p>
          )}
          {pr.batchRequestId && <p className="text-green-700">Batch ID: <span className="font-mono">{pr.batchRequestId}</span></p>}
          {pr.barcode && <p className="text-muted-foreground">Barcode: <span className="font-mono">{pr.barcode}</span></p>}
          {pr.batchStatusUrl && (
            <a href={pr.batchStatusUrl} target="_blank" rel="noreferrer"
              className="flex items-center gap-1 text-blue-600 hover:underline">
              <ExternalLink className="w-3 h-3" /> تتبع حالة الرفع
            </a>
          )}
          {pr.productSearchUrl && (
            <a href={pr.productSearchUrl} target="_blank" rel="noreferrer"
              className="flex items-center gap-1 text-blue-600 hover:underline">
              <ExternalLink className="w-3 h-3" /> البحث عن المنتج على Trendyol
            </a>
          )}
          {pr.warning && (
            <p className="text-amber-700">
              ⚠ {pr.warning}
            </p>
          )}
        </div>
      )}
    </div>
  );
}

interface PreparedPayload {
  id: string;
  title: string;
  curlCommand: string;
  payload: object;
  imageUrls: string[];
}

interface ManualUploadDialogProps {
  open: boolean;
  onOpenChange: (v: boolean) => void;
  payloads: PreparedPayload[];
  onDownload: () => void;
}

function ManualUploadDialog({ open, onOpenChange, payloads, onDownload }: ManualUploadDialogProps) {
  const [copied, setCopied] = useState<string | null>(null);

  const handleCopy = (id: string, text: string) => {
    navigator.clipboard.writeText(text).then(() => {
      setCopied(id);
      setTimeout(() => setCopied(null), 2000);
    });
  };

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-w-2xl max-h-[80vh] overflow-y-auto" dir="rtl">
        <DialogHeader>
          <DialogTitle className="flex items-center gap-2">
            <Terminal className="w-5 h-5" /> الرفع اليدوي عبر جهازك
          </DialogTitle>
          <DialogDescription>
            الصور رُفعت على الخادم. الآن نفّذ الأوامر التالية من جهازك (Mac/Linux) أو استخدم Postman.
          </DialogDescription>
        </DialogHeader>

        <div className="mt-3 p-3 rounded-xl bg-amber-50 border border-amber-200 text-sm text-amber-800 space-y-1">
          <p className="font-semibold">⚠ مهم: استبدل القيم التالية في الأوامر</p>
          <p><code className="bg-amber-100 px-1 rounded">YOUR_API_KEY</code> — من إعدادات Trendyol Seller Panel</p>
          <p><code className="bg-amber-100 px-1 rounded">YOUR_API_SECRET</code> — من إعدادات Trendyol Seller Panel</p>
        </div>

        <div className="space-y-4 mt-2">
          {payloads.map(p => (
            <div key={p.id} className="border rounded-xl p-3 space-y-2">
              <p className="font-semibold text-sm">{p.title}</p>
              <div className="relative">
                <pre className="text-xs bg-muted rounded-lg p-3 overflow-x-auto whitespace-pre-wrap break-all font-mono leading-relaxed">
                  {p.curlCommand}
                </pre>
                <button
                  onClick={() => handleCopy(p.id, p.curlCommand)}
                  className="absolute top-2 left-2 p-1.5 rounded-md bg-background border hover:bg-muted transition-colors"
                  title="نسخ الأمر"
                >
                  {copied === p.id
                    ? <CheckCircle2 className="w-3.5 h-3.5 text-green-600" />
                    : <Copy className="w-3.5 h-3.5" />
                  }
                </button>
              </div>
              {p.imageUrls.length > 0 && (
                <p className="text-xs text-muted-foreground">صور مرفوعة: {p.imageUrls.length}</p>
              )}
            </div>
          ))}
        </div>

        <div className="flex gap-2 pt-2 border-t">
          <Button onClick={onDownload} className="gap-2 flex-1">
            <Download className="w-4 h-4" />
            تحميل الملف JSON (جميع المنتجات)
          </Button>
        </div>
      </DialogContent>
    </Dialog>
  );
}

interface TrendyolPublisherProps {
  groups: ProductGroup[];
  onStartPublish: () => void;
  publishing: boolean;
  credentialsStatus: CredentialsStatus | null;
  onCredentialsUpdated: (status: CredentialsStatus) => void;
  onPrepareManual: () => void;
  preparing: boolean;
  preparedPayloads: PreparedPayload[] | null;
  onDownloadPayloads: () => void;
}

export function TrendyolPublisher({
  groups,
  onStartPublish,
  publishing,
  credentialsStatus,
  onCredentialsUpdated,
  onPrepareManual,
  preparing,
  preparedPayloads,
  onDownloadPayloads,
}: TrendyolPublisherProps) {
  const [settingsOpen, setSettingsOpen] = useState(false);
  const [manualDialogOpen, setManualDialogOpen] = useState(false);

  const completedGroups = groups.filter(g => g.status === "done" && g.data);
  const publishingGroups = groups.filter(g => g.publishStatus);
  const successCount = groups.filter(g => g.publishStatus === "success").length;
  const errorCount = groups.filter(g => g.publishStatus === "error").length;
  const hasCloudflareError = groups.some(g => g.publishResult?.error?.includes("Cloudflare"));

  return (
    <section className="space-y-4">
      <SettingsDialog
        open={settingsOpen}
        onOpenChange={setSettingsOpen}
        onSaved={onCredentialsUpdated}
      />
      {preparedPayloads && preparedPayloads.length > 0 && (
        <ManualUploadDialog
          open={manualDialogOpen}
          onOpenChange={setManualDialogOpen}
          payloads={preparedPayloads}
          onDownload={onDownloadPayloads}
        />
      )}

      <div className="flex items-center justify-between gap-3 flex-wrap">
        <div className="flex items-center gap-3">
          <span className="flex items-center justify-center w-8 h-8 rounded-full bg-[#FF6000] text-white font-bold font-display text-sm">
            <Upload className="w-4 h-4" />
          </span>
          <h3 className="text-xl font-bold">الرفع المباشر على Trendyol</h3>
        </div>

        <div className="flex items-center gap-2 flex-wrap">
          <Button
            variant="outline"
            size="sm"
            onClick={() => setSettingsOpen(true)}
            className="gap-1.5 rounded-full h-9"
          >
            <Settings2 className="w-4 h-4" />
            إعدادات API
          </Button>

          <Button
            onClick={onStartPublish}
            disabled={publishing || completedGroups.length === 0 || !credentialsStatus?.configured}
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

      {/* Credentials status */}
      {credentialsStatus === null && (
        <div className="flex items-center gap-2 p-3 rounded-xl bg-muted/50 border text-sm text-muted-foreground">
          <Loader2 className="w-4 h-4 animate-spin shrink-0" />
          <span>جاري التحقق من إعدادات الاتصال...</span>
        </div>
      )}

      {credentialsStatus && !credentialsStatus.configured && (
        <div className="flex items-start gap-3 p-4 rounded-xl bg-amber-50 border border-amber-200 text-sm text-amber-800">
          <KeyRound className="w-5 h-5 shrink-0 mt-0.5" />
          <div>
            <p className="font-semibold mb-1">بيانات الاتصال غير مُعدَّة</p>
            <p className="text-xs text-amber-700">
              انقر على "إعدادات API" لإدخال بيانات Trendyol Seller API مرة واحدة.
            </p>
          </div>
        </div>
      )}

      {credentialsStatus?.configured && (
        <div className="flex items-center gap-2 p-3 rounded-xl bg-green-50 border border-green-200 text-sm text-green-800">
          <CheckCircle2 className="w-4 h-4 shrink-0" />
          <span>
            بيانات Trendyol مُعدَّة · Supplier ID:{" "}
            <span className="font-mono">{credentialsStatus.supplierId}</span>
          </span>
        </div>
      )}

      {/* Per-product results */}
      {publishingGroups.length > 0 && (
        <div className="space-y-2">
          {(successCount + errorCount) > 0 && (
            <div className="flex items-center gap-4 text-sm font-medium">
              {successCount > 0 && <span className="text-green-700">✓ نجح {successCount} منتج</span>}
              {errorCount > 0 && <span className="text-red-600">✗ فشل {errorCount} منتج</span>}
            </div>
          )}
          <div className="space-y-2">
            {groups.filter(g => g.publishStatus).map(group => (
              <PublishStatusRow key={group.id} group={group} />
            ))}
          </div>
        </div>
      )}

      {/* Cloudflare block notice + manual upload option */}
      {(hasCloudflareError || preparedPayloads) && (
        <div className="rounded-2xl border-2 border-amber-200 bg-amber-50 p-4 space-y-3">
          <div className="flex items-start gap-3">
            <AlertTriangle className="w-5 h-5 text-amber-600 shrink-0 mt-0.5" />
            <div className="space-y-1">
              <p className="font-semibold text-amber-900 text-sm">Trendyol تحجب خوادم Replit</p>
              <p className="text-xs text-amber-800 leading-relaxed">
                خوادم Replit محجوبة بواسطة Cloudflare من الوصول لـ Trendyol API. الحل: نُحضّر البيانات كاملة (نرفع الصور + نبني الحمولة) ثم ترفع أنت من جهازك بأمر curl واحد.
              </p>
            </div>
          </div>

          <div className="flex flex-wrap gap-2">
            <Button
              onClick={onPrepareManual}
              disabled={preparing || completedGroups.length === 0}
              variant="outline"
              className="gap-2 border-amber-300 bg-white hover:bg-amber-50 text-amber-900"
            >
              {preparing ? (
                <><Loader2 className="w-4 h-4 animate-spin" />جاري التحضير...</>
              ) : (
                <><Terminal className="w-4 h-4" />تحضير البيانات للرفع اليدوي</>
              )}
            </Button>

            {preparedPayloads && preparedPayloads.length > 0 && (
              <>
                <Button
                  onClick={() => setManualDialogOpen(true)}
                  className="gap-2 bg-amber-600 hover:bg-amber-700 text-white"
                >
                  <Terminal className="w-4 h-4" />
                  عرض أوامر curl ({preparedPayloads.length})
                </Button>
                <Button
                  onClick={onDownloadPayloads}
                  variant="outline"
                  className="gap-2 border-amber-300"
                >
                  <Download className="w-4 h-4" />
                  تحميل JSON
                </Button>
              </>
            )}
          </div>

          {preparedPayloads && preparedPayloads.length > 0 && (
            <p className="text-xs text-amber-700">
              ✓ {preparedPayloads.length} منتج جاهز · الصور رُفعت على الخادم · افتح "أوامر curl" لتنفيذها من جهازك
            </p>
          )}
        </div>
      )}

      {credentialsStatus?.configured && completedGroups.length > 0 && !publishing && publishingGroups.length === 0 && !hasCloudflareError && !preparedPayloads && (
        <p className="text-xs text-muted-foreground">
          سيُرفع كل منتج محلل مع صوره. الصور تُخزَّن على الخادم وترسل إلى Trendyol كروابط عامة.
        </p>
      )}
    </section>
  );
}
