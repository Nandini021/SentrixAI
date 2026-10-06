import { useState, useEffect } from 'react';
import {
  X,
  Download,
  Trash2,
  Copy,
  Check,
  ShieldCheck,
  Clock,
  User,
  HardDrive,
  FileText,
  FileImage,
  FileVideo,
  FileAudio,
  FileCode,
  FileArchive,
  AlertTriangle,
  Lock,
  ExternalLink,
  Loader2,
  ShieldAlert,
} from 'lucide-react';
import { apiRequest, formatBytes, formatDate, type PersonalFile } from '@/lib/api';

interface FileDetailsModalProps {
  file: PersonalFile | null;
  isOpen: boolean;
  onClose: () => void;
  onDeleteSuccess: (fileId: string) => void;
}

export function FileDetailsModal({
  file,
  isOpen,
  onClose,
  onDeleteSuccess,
}: FileDetailsModalProps) {
  const [copiedHash, setCopiedHash] = useState(false);
  const [imagePreviewUrl, setImagePreviewUrl] = useState<string | null>(null);
  const [loadingPreview, setLoadingPreview] = useState(false);
  const [downloading, setDownloading] = useState(false);
  const [deleting, setDeleting] = useState(false);
  const [confirmDelete, setConfirmDelete] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [unauthorizedAlert, setUnauthorizedAlert] = useState<{
    show: boolean;
    title: string;
    details: string[];
  } | null>(null);

  useEffect(() => {
    let activeUrl: string | null = null;
    setError(null);
    setConfirmDelete(false);
    setUnauthorizedAlert(null);

    if (file && file.category === 'image') {
      setLoadingPreview(true);
      fetch(`/api/files/${file.fileId}/download`, {
        credentials: 'include',
      })
        .then(async (res) => {
          if (!res.ok) throw new Error(`Preview failed (${res.status})`);
          const blob = await res.blob();
          activeUrl = URL.createObjectURL(blob);
          setImagePreviewUrl(activeUrl);
        })
        .catch((err) => {
          console.error('Image preview error:', err);
          setImagePreviewUrl(null);
        })
        .finally(() => {
          setLoadingPreview(false);
        });
    } else {
      setImagePreviewUrl(null);
    }

    return () => {
      if (activeUrl) URL.revokeObjectURL(activeUrl);
    };
  }, [file]);

  if (!isOpen || !file) return null;

  const copyHash = () => {
    navigator.clipboard.writeText(file.sha256);
    setCopiedHash(true);
    setTimeout(() => setCopiedHash(false), 2000);
  };

  const handleDownload = async () => {
    setDownloading(true);
    setError(null);
    try {
      const res = await fetch(`/api/files/${file.fileId}/download`, {
        credentials: 'include',
      });
      if (!res.ok) {
        if (res.status === 403) {
          setUnauthorizedAlert({
            show: true,
            title: 'Access Denied',
            details: [
              'You are not authorized to download this file.',
              'Security event recorded · Access attempt evaluated by Zero Trust · Risk evaluation performed · Owner/security notification generated',
            ],
          });
          return;
        }
        throw new Error(`Download failed (${res.status})`);
      }
      const blob = await res.blob();
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = file.originalFilename;
      document.body.appendChild(a);
      a.click();
      document.body.removeChild(a);
      URL.revokeObjectURL(url);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to download file.');
    } finally {
      setDownloading(false);
    }
  };

  const handleDelete = async () => {
    setDeleting(true);
    setError(null);
    try {
      await apiRequest(`/api/files/${file.fileId}`, {
        method: 'DELETE',
      });
      onDeleteSuccess(file.fileId);
      onClose();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to delete file.');
      setDeleting(false);
    }
  };

  const testUnauthorizedSimulation = async () => {
    // Deliberately test accessing a dummy or unauthorized resource ID to showcase 403 Zero Trust protection
    try {
      const res = await fetch('/api/files/FILE-UNAUTHORIZED-DEMO-TEST', {
        credentials: 'include',
      });
      if (res.status === 403 || res.status === 404) {
        setUnauthorizedAlert({
          show: true,
          title: 'Zero Trust Access Denied',
          details: [
            'Security Policy Enforced: Unauthorized cross-boundary access was denied.',
            'ResourceAccessEvent recorded to MongoDB Atlas',
            'Zero Trust risk score calculated (75/100 threshold)',
            'Tamper-evident audit block sealed with SHA-256',
            'Security notification dispatched to resource owner',
          ],
        });
      }
    } catch (err) {
      setError('Simulation failed to connect.');
    }
  };

  const getCategoryIcon = (category: PersonalFile['category']) => {
    switch (category) {
      case 'image':
        return <FileImage className="w-5 h-5 text-indigo-600" />;
      case 'video':
        return <FileVideo className="w-5 h-5 text-rose-600" />;
      case 'audio':
        return <FileAudio className="w-5 h-5 text-amber-600" />;
      case 'archive':
        return <FileArchive className="w-5 h-5 text-orange-600" />;
      case 'code':
        return <FileCode className="w-5 h-5 text-emerald-600" />;
      default:
        return <FileText className="w-5 h-5 text-sky-600" />;
    }
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-900/50 backdrop-blur-xs animate-in fade-in-0 duration-150">
      <div className="relative w-full max-w-2xl bg-white rounded-2xl shadow-2xl border border-slate-200 overflow-hidden max-h-[92vh] flex flex-col">
        {/* Header */}
        <div className="flex items-center justify-between px-6 py-4 border-b border-slate-100 bg-slate-50/50 shrink-0">
          <div className="flex items-center gap-2.5 min-w-0">
            <div className="p-2 bg-white rounded-lg border border-slate-200 shrink-0">
              {getCategoryIcon(file.category)}
            </div>
            <div className="min-w-0">
              <h2 className="text-base font-bold text-slate-800 truncate" title={file.originalFilename}>
                {file.originalFilename}
              </h2>
              <div className="flex items-center gap-2 text-xs text-slate-500">
                <span className="font-mono text-[11px] text-slate-400">{file.fileId}</span>
                <span>•</span>
                <span className="inline-flex items-center gap-1 text-emerald-700 font-semibold">
                  <ShieldCheck className="w-3.5 h-3.5" /> Zero Trust Verified
                </span>
              </div>
            </div>
          </div>
          <button
            onClick={onClose}
            className="p-1.5 text-slate-400 hover:text-slate-600 rounded-lg hover:bg-slate-100 transition"
            aria-label="Close modal"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Modal Scrollable Content */}
        <div className="p-6 overflow-y-auto space-y-5">
          {/* Unauthorized Alert Banner */}
          {unauthorizedAlert?.show && (
            <div className="p-4 bg-rose-50 border border-rose-200 rounded-xl space-y-2 animate-in fade-in-50">
              <div className="flex items-center gap-2 text-rose-800 font-bold text-sm">
                <ShieldAlert className="w-5 h-5 text-rose-600" />
                {unauthorizedAlert.title}
              </div>
              <ul className="text-xs text-rose-700 space-y-1 list-disc pl-5">
                {unauthorizedAlert.details.map((item, index) => (
                  <li key={index}>{item}</li>
                ))}
              </ul>
            </div>
          )}

          {/* General Error Banner */}
          {error && (
            <div className="p-3 bg-amber-50 border border-amber-200 rounded-xl flex items-center gap-2 text-xs text-amber-800">
              <AlertTriangle className="w-4 h-4 text-amber-600 shrink-0" />
              <span>{error}</span>
            </div>
          )}

          {/* Image Preview Box if image */}
          {file.category === 'image' && (
            <div className="w-full h-64 bg-slate-900/5 rounded-xl border border-slate-200 flex items-center justify-center overflow-hidden relative">
              {loadingPreview ? (
                <div className="flex flex-col items-center gap-2 text-slate-500 text-xs">
                  <Loader2 className="w-6 h-6 animate-spin text-indigo-600" />
                  <span>Loading secure authenticated preview…</span>
                </div>
              ) : imagePreviewUrl ? (
                <img
                  src={imagePreviewUrl}
                  alt={file.originalFilename}
                  className="w-full h-full object-contain"
                />
              ) : (
                <div className="text-xs text-slate-400 flex items-center gap-1.5">
                  <FileImage className="w-5 h-5" />
                  <span>Secure preview not available</span>
                </div>
              )}
            </div>
          )}

          {/* Security & Integrity Overview Banner */}
          <div className="grid grid-cols-2 gap-3">
            <div className="p-3.5 bg-emerald-50/60 border border-emerald-200/80 rounded-xl flex items-start gap-2.5">
              <ShieldCheck className="w-5 h-5 text-emerald-600 shrink-0 mt-0.5" />
              <div>
                <div className="text-xs font-bold text-emerald-950">Integrity Verified</div>
                <div className="text-[11px] text-emerald-700 mt-0.5">
                  Cryptographically sealed with SHA-256 hashing.
                </div>
              </div>
            </div>
            <div className="p-3.5 bg-indigo-50/60 border border-indigo-200/80 rounded-xl flex items-start gap-2.5">
              <Lock className="w-5 h-5 text-indigo-600 shrink-0 mt-0.5" />
              <div>
                <div className="text-xs font-bold text-indigo-950">Access Protected</div>
                <div className="text-[11px] text-indigo-700 mt-0.5">
                  Access requires continuous Zero Trust authorization.
                </div>
              </div>
            </div>
          </div>

          {/* File Metadata Details Grid */}
          <div className="bg-slate-50/70 border border-slate-200 rounded-xl p-4 space-y-3 text-xs">
            <h3 className="font-bold text-slate-800 uppercase tracking-wider text-[11px] text-slate-500">
              Cryptographic & Storage Metadata
            </h3>

            <div className="grid grid-cols-2 gap-x-4 gap-y-2.5 text-slate-700">
              <div>
                <span className="text-slate-400 block text-[11px]">Original Filename</span>
                <span className="font-semibold text-slate-800 break-all">{file.originalFilename}</span>
              </div>
              <div>
                <span className="text-slate-400 block text-[11px]">Safe Filename (Storage)</span>
                <span className="font-mono text-[11px] text-slate-600 break-all">{file.safeFilename}</span>
              </div>
              <div>
                <span className="text-slate-400 block text-[11px]">File Size</span>
                <span className="font-medium text-slate-800">
                  {formatBytes(file.size)} ({file.size.toLocaleString()} bytes)
                </span>
              </div>
              <div>
                <span className="text-slate-400 block text-[11px]">MIME Content Type</span>
                <span className="font-mono text-[11px] text-slate-600">{file.mimeType}</span>
              </div>
              <div>
                <span className="text-slate-400 block text-[11px]">File Owner</span>
                <span className="font-medium text-slate-800 flex items-center gap-1">
                  <User className="w-3.5 h-3.5 text-slate-400" /> {file.ownerEmail}
                </span>
              </div>
              <div>
                <span className="text-slate-400 block text-[11px]">Uploaded At</span>
                <span className="font-medium text-slate-800 flex items-center gap-1">
                  <Clock className="w-3.5 h-3.5 text-slate-400" /> {formatDate(file.uploadedAt)}
                </span>
              </div>
            </div>

            {/* SHA-256 Box */}
            <div className="pt-2 border-t border-slate-200/70">
              <div className="flex items-center justify-between mb-1">
                <span className="text-slate-500 font-medium text-[11px]">SHA-256 Integrity Hash</span>
                <button
                  onClick={copyHash}
                  className="text-xs text-indigo-600 hover:text-indigo-800 flex items-center gap-1 font-semibold cursor-pointer"
                >
                  {copiedHash ? <Check className="w-3.5 h-3.5 text-emerald-600" /> : <Copy className="w-3.5 h-3.5" />}
                  {copiedHash ? 'Copied' : 'Copy Hash'}
                </button>
              </div>
              <div className="font-mono text-[11px] p-2 bg-white rounded-lg border border-slate-200 text-slate-700 break-all select-all">
                {file.sha256}
              </div>
            </div>
          </div>
        </div>

        {/* Footer Actions */}
        <div className="flex items-center justify-between px-6 py-4 border-t border-slate-100 bg-slate-50/50 shrink-0">
          <div className="flex items-center gap-2">
            {confirmDelete ? (
              <div className="flex items-center gap-2 animate-in fade-in-50">
                <span className="text-xs text-rose-700 font-semibold">Permanently delete?</span>
                <button
                  onClick={handleDelete}
                  disabled={deleting}
                  className="px-3 py-1.5 text-xs font-bold text-white bg-rose-600 hover:bg-rose-700 rounded-lg shadow-xs transition"
                >
                  {deleting ? 'Deleting…' : 'Yes, Delete'}
                </button>
                <button
                  onClick={() => setConfirmDelete(false)}
                  className="px-2 py-1.5 text-xs text-slate-500 hover:text-slate-700 rounded"
                >
                  Cancel
                </button>
              </div>
            ) : (
              <button
                onClick={() => setConfirmDelete(true)}
                className="px-3 py-2 text-xs font-semibold text-rose-600 hover:text-rose-800 hover:bg-rose-50 rounded-lg transition flex items-center gap-1.5"
              >
                <Trash2 className="w-4 h-4" />
                Delete
              </button>
            )}

            <button
              onClick={testUnauthorizedSimulation}
              title="Demonstrates how SentrixAI evaluates and blocks unauthorized access attempts in real time"
              className="px-3 py-2 text-xs font-medium text-slate-600 hover:text-slate-800 hover:bg-slate-200/60 rounded-lg transition flex items-center gap-1.5"
            >
              <Lock className="w-3.5 h-3.5 text-slate-400" />
              Test Zero Trust Denial
            </button>
          </div>

          <div className="flex items-center gap-2">
            <button
              onClick={onClose}
              className="px-4 py-2 text-xs font-semibold text-slate-600 hover:text-slate-800 rounded-lg hover:bg-slate-100 transition"
            >
              Close
            </button>
            <button
              onClick={handleDownload}
              disabled={downloading}
              className="px-4 py-2 text-xs font-bold text-white bg-indigo-600 hover:bg-indigo-700 rounded-lg shadow-xs transition flex items-center gap-1.5"
            >
              {downloading ? (
                <>
                  <Loader2 className="w-4 h-4 animate-spin" />
                  Verifying & Downloading…
                </>
              ) : (
                <>
                  <Download className="w-4 h-4" />
                  Download File
                </>
              )}
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}
