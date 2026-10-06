import { useState, useEffect, useMemo, type DragEvent } from 'react';
import {
  UploadCloud,
  Search,
  Grid,
  List,
  Filter,
  FileText,
  FileImage,
  FileVideo,
  FileAudio,
  FileCode,
  FileArchive,
  Download,
  Trash2,
  Eye,
  ShieldCheck,
  FolderOpen,
  ArrowUpDown,
  CheckCircle,
  Loader2,
  Lock,
} from 'lucide-react';
import { apiRequest, formatBytes, formatDate, type PersonalFile } from '@/lib/api';
import { FileUploadModal } from './FileUploadModal';
import { FileDetailsModal } from './FileDetailsModal';

interface MyFilesViewProps {
  onNotify?: (message: string, tone?: 'info' | 'error') => void;
}

function SecureThumbnail({ fileId, alt }: { fileId: string; alt: string }) {
  const [src, setSrc] = useState<string | null>(null);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    let active = true;
    let url: string | null = null;
    fetch(`/api/files/${fileId}/download`, { credentials: 'include' })
      .then((res) => {
        if (!res.ok) throw new Error('Thumbnail error');
        return res.blob();
      })
      .then((blob) => {
        if (!active) return;
        url = URL.createObjectURL(blob);
        setSrc(url);
      })
      .catch(() => {
        if (active) setSrc(null);
      })
      .finally(() => {
        if (active) setLoading(false);
      });

    return () => {
      active = false;
      if (url) URL.revokeObjectURL(url);
    };
  }, [fileId]);

  if (loading) {
    return (
      <div className="w-full h-full flex items-center justify-center bg-slate-100 text-slate-400">
        <Loader2 className="w-4 h-4 animate-spin" />
      </div>
    );
  }

  if (!src) {
    return (
      <div className="w-full h-full flex items-center justify-center bg-indigo-50/50 text-indigo-500">
        <FileImage className="w-8 h-8" />
      </div>
    );
  }

  return <img src={src} alt={alt} className="w-full h-full object-cover" />;
}

export function MyFilesView({ onNotify }: MyFilesViewProps) {
  const [files, setFiles] = useState<PersonalFile[]>([]);
  const [loading, setLoading] = useState(true);
  const [searchQuery, setSearchQuery] = useState('');
  const [activeCategory, setActiveCategory] = useState<string>('all');
  const [sortBy, setSortBy] = useState<'newest' | 'oldest' | 'name' | 'size'>('newest');
  const [viewMode, setViewMode] = useState<'grid' | 'list'>('grid');

  // Modal states
  const [uploadModalOpen, setUploadModalOpen] = useState(false);
  const [selectedFileForDetails, setSelectedFileForDetails] = useState<PersonalFile | null>(null);
  const [dragOverPage, setDragOverPage] = useState(false);

  const fetchFiles = async () => {
    setLoading(true);
    try {
      const res = await apiRequest<{ items: PersonalFile[]; total: number }>('/api/files');
      setFiles(res.items || []);
    } catch (err) {
      console.error('Failed to load files:', err);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    fetchFiles();
  }, []);

  const handleDragOver = (e: DragEvent<HTMLDivElement>) => {
    e.preventDefault();
    e.stopPropagation();
    if (!dragOverPage) setDragOverPage(true);
  };

  const handleDragLeave = (e: DragEvent<HTMLDivElement>) => {
    e.preventDefault();
    e.stopPropagation();
    setDragOverPage(false);
  };

  const handleDrop = (e: DragEvent<HTMLDivElement>) => {
    e.preventDefault();
    e.stopPropagation();
    setDragOverPage(false);
    if (e.dataTransfer.files && e.dataTransfer.files.length > 0) {
      setUploadModalOpen(true);
    }
  };

  const filteredAndSortedFiles = useMemo(() => {
    return files
      .filter((file) => {
        // Category filter
        if (activeCategory === 'photos' && file.category !== 'image') return false;
        if (activeCategory === 'documents' && file.category !== 'document') return false;
        if (activeCategory === 'videos' && file.category !== 'video') return false;
        if (activeCategory === 'audio' && file.category !== 'audio') return false;
        if (
          activeCategory === 'other' &&
          file.category !== 'code' &&
          file.category !== 'archive' &&
          file.category !== 'other'
        )
          return false;

        // Search query
        if (searchQuery.trim()) {
          const q = searchQuery.toLowerCase();
          return (
            file.originalFilename.toLowerCase().includes(q) ||
            file.sha256.toLowerCase().includes(q) ||
            file.mimeType.toLowerCase().includes(q)
          );
        }
        return true;
      })
      .sort((a, b) => {
        if (sortBy === 'newest') return new Date(b.uploadedAt).getTime() - new Date(a.uploadedAt).getTime();
        if (sortBy === 'oldest') return new Date(a.uploadedAt).getTime() - new Date(b.uploadedAt).getTime();
        if (sortBy === 'name') return a.originalFilename.localeCompare(b.originalFilename);
        if (sortBy === 'size') return b.size - a.size;
        return 0;
      });
  }, [files, activeCategory, searchQuery, sortBy]);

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

  const handleQuickDownload = async (e: React.MouseEvent, file: PersonalFile) => {
    e.stopPropagation();
    try {
      const res = await fetch(`/api/files/${file.fileId}/download`, { credentials: 'include' });
      if (!res.ok) throw new Error('Download failed');
      const blob = await res.blob();
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = file.originalFilename;
      document.body.appendChild(a);
      a.click();
      document.body.removeChild(a);
      URL.revokeObjectURL(url);
      if (onNotify) onNotify(`Downloaded ${file.originalFilename}`);
    } catch {
      if (onNotify) onNotify('Unable to download file.', 'error');
    }
  };

  const categories = [
    { id: 'all', label: 'All Files' },
    { id: 'photos', label: 'Photos' },
    { id: 'documents', label: 'Documents' },
    { id: 'videos', label: 'Videos' },
    { id: 'audio', label: 'Audio' },
    { id: 'other', label: 'Other' },
  ];

  return (
    <div
      onDragOver={handleDragOver}
      onDragLeave={handleDragLeave}
      onDrop={handleDrop}
      className="space-y-5 relative min-h-[500px]"
    >
      {/* Drag overlay notice */}
      {dragOverPage && (
        <div className="absolute inset-0 z-30 bg-indigo-50/80 border-2 border-dashed border-indigo-500 rounded-2xl flex flex-col items-center justify-center pointer-events-none backdrop-blur-2xs">
          <UploadCloud className="w-12 h-12 text-indigo-600 animate-bounce mb-2" />
          <h3 className="text-base font-bold text-indigo-900">Drop files to upload & secure</h3>
          <p className="text-xs text-indigo-700">Files will be cryptographically hashed with SHA-256</p>
        </div>
      )}

      {/* Top Action Bar */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 bg-white p-4 rounded-2xl border border-slate-200/80 shadow-xs">
        <div className="flex items-center gap-2">
          <div className="p-2 bg-indigo-50 text-indigo-700 rounded-xl">
            <FolderOpen className="w-5 h-5" />
          </div>
          <div>
            <h2 className="text-base font-bold text-slate-800">My Files</h2>
            <p className="text-xs text-slate-500">
              {files.length} {files.length === 1 ? 'file' : 'files'} protected by continuous access verification
            </p>
          </div>
        </div>

        <button
          onClick={() => setUploadModalOpen(true)}
          className="px-4 py-2.5 text-xs font-bold text-white bg-indigo-600 hover:bg-indigo-700 rounded-xl shadow-xs transition flex items-center justify-center gap-2 cursor-pointer"
        >
          <UploadCloud className="w-4 h-4" />
          + Upload Files
        </button>
      </div>

      {/* Filter Tabs & Search Bar */}
      <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-3">
        {/* Category Pills */}
        <div className="flex items-center gap-1.5 overflow-x-auto pb-1 sm:pb-0">
          {categories.map((cat) => (
            <button
              key={cat.id}
              onClick={() => setActiveCategory(cat.id)}
              className={`px-3.5 py-1.5 rounded-xl text-xs font-semibold whitespace-nowrap transition cursor-pointer ${
                activeCategory === cat.id
                  ? 'bg-slate-900 text-white shadow-xs'
                  : 'bg-white text-slate-600 hover:text-slate-900 hover:bg-slate-100 border border-slate-200/70'
              }`}
            >
              {cat.label}
            </button>
          ))}
        </div>

        {/* Search, Sort, View Controls */}
        <div className="flex items-center gap-2">
          <div className="relative flex-1 sm:w-56">
            <Search className="w-3.5 h-3.5 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
            <input
              type="text"
              placeholder="Search files…"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              className="w-full pl-8 pr-3 py-1.5 text-xs bg-white border border-slate-200 rounded-xl text-slate-800 placeholder:text-slate-400 focus:outline-hidden focus:border-indigo-500"
            />
          </div>

          <div className="relative">
            <select
              value={sortBy}
              onChange={(e) => setSortBy(e.target.value as any)}
              className="pl-3 pr-7 py-1.5 text-xs bg-white border border-slate-200 rounded-xl text-slate-700 font-medium focus:outline-hidden focus:border-indigo-500 cursor-pointer appearance-none"
            >
              <option value="newest">Newest</option>
              <option value="oldest">Oldest</option>
              <option value="name">Name (A-Z)</option>
              <option value="size">Size</option>
            </select>
            <ArrowUpDown className="w-3 h-3 text-slate-400 absolute right-2.5 top-1/2 -translate-y-1/2 pointer-events-none" />
          </div>

          <div className="flex items-center bg-white border border-slate-200 rounded-xl p-0.5">
            <button
              onClick={() => setViewMode('grid')}
              className={`p-1.5 rounded-lg text-slate-600 transition cursor-pointer ${
                viewMode === 'grid' ? 'bg-slate-100 text-indigo-700 font-bold' : 'hover:bg-slate-50'
              }`}
              title="Grid View"
            >
              <Grid className="w-3.5 h-3.5" />
            </button>
            <button
              onClick={() => setViewMode('list')}
              className={`p-1.5 rounded-lg text-slate-600 transition cursor-pointer ${
                viewMode === 'list' ? 'bg-slate-100 text-indigo-700 font-bold' : 'hover:bg-slate-50'
              }`}
              title="List View"
            >
              <List className="w-3.5 h-3.5" />
            </button>
          </div>
        </div>
      </div>

      {/* Content Area */}
      {loading ? (
        <div className="bg-white rounded-2xl border border-slate-200/80 p-16 flex flex-col items-center justify-center text-center">
          <Loader2 className="w-8 h-8 animate-spin text-indigo-600 mb-3" />
          <p className="text-xs font-semibold text-slate-700">Verifying Zero Trust session & loading files…</p>
        </div>
      ) : files.length === 0 ? (
        // Empty State: zero files in workspace
        <div className="bg-white rounded-2xl border border-slate-200/80 p-16 flex flex-col items-center justify-center text-center">
          <div className="w-16 h-16 rounded-2xl bg-indigo-50 border border-indigo-100 flex items-center justify-center text-indigo-600 mb-4 shadow-xs">
            <ShieldCheck className="w-8 h-8" />
          </div>
          <h3 className="text-base font-bold text-slate-800">Your secure workspace is empty</h3>
          <p className="text-xs text-slate-500 max-w-sm mt-1.5 mb-6 leading-relaxed">
            Upload your first file to start building your protected workspace. Every file is protected by Zero Trust
            access verification and cryptographically sealed.
          </p>
          <button
            onClick={() => setUploadModalOpen(true)}
            className="px-5 py-2.5 text-xs font-bold text-white bg-indigo-600 hover:bg-indigo-700 rounded-xl shadow-xs transition flex items-center gap-2 cursor-pointer"
          >
            <UploadCloud className="w-4 h-4" />
            Upload Files
          </button>
        </div>
      ) : filteredAndSortedFiles.length === 0 ? (
        // No results matching search or active filter
        <div className="bg-white rounded-2xl border border-slate-200/80 p-12 flex flex-col items-center justify-center text-center">
          <Search className="w-8 h-8 text-slate-400 mb-2" />
          <h4 className="text-sm font-bold text-slate-800">No matching files found</h4>
          <p className="text-xs text-slate-500 mt-1">Try adjusting your search terms or category filters.</p>
        </div>
      ) : viewMode === 'grid' ? (
        // Grid View
        <div className="grid grid-cols-1 sm:grid-cols-2 md:grid-cols-3 lg:grid-cols-4 gap-4">
          {filteredAndSortedFiles.map((file) => (
            <div
              key={file.fileId}
              onClick={() => setSelectedFileForDetails(file)}
              className="group bg-white rounded-2xl border border-slate-200/80 hover:border-indigo-400/80 shadow-xs hover:shadow-md transition-all duration-150 overflow-hidden flex flex-col cursor-pointer"
            >
              {/* Card Preview / Thumbnail area */}
              <div className="h-36 bg-slate-50 border-b border-slate-100 relative overflow-hidden flex items-center justify-center">
                {file.category === 'image' ? (
                  <SecureThumbnail fileId={file.fileId} alt={file.originalFilename} />
                ) : (
                  <div className="w-12 h-12 rounded-xl bg-white shadow-xs border border-slate-200 flex items-center justify-center">
                    {getCategoryIcon(file.category)}
                  </div>
                )}

                {/* Badge for Zero Trust */}
                <div className="absolute top-2.5 right-2.5">
                  <span className="px-2 py-0.5 rounded-full text-[10px] font-bold bg-white/90 text-emerald-800 border border-emerald-200 backdrop-blur-xs flex items-center gap-1 shadow-xs">
                    <ShieldCheck className="w-3 h-3 text-emerald-600" /> Sealed
                  </span>
                </div>
              </div>

              {/* Card Metadata */}
              <div className="p-3.5 flex-1 flex flex-col justify-between">
                <div>
                  <h4
                    className="text-xs font-bold text-slate-800 truncate group-hover:text-indigo-600 transition"
                    title={file.originalFilename}
                  >
                    {file.originalFilename}
                  </h4>
                  <div className="flex items-center gap-2 mt-1 text-[11px] text-slate-400">
                    <span>{formatBytes(file.size)}</span>
                    <span>•</span>
                    <span className="capitalize">{file.category}</span>
                  </div>
                </div>

                <div className="mt-3 pt-2.5 border-t border-slate-100 flex items-center justify-between text-[11px] text-slate-400">
                  <span>{new Date(file.uploadedAt).toLocaleDateString()}</span>
                  <div className="flex items-center gap-1">
                    <button
                      onClick={(e) => handleQuickDownload(e, file)}
                      className="p-1.5 text-slate-400 hover:text-indigo-600 hover:bg-indigo-50 rounded-lg transition"
                      title="Download"
                    >
                      <Download className="w-3.5 h-3.5" />
                    </button>
                    <button
                      onClick={(e) => {
                        e.stopPropagation();
                        setSelectedFileForDetails(file);
                      }}
                      className="p-1.5 text-slate-400 hover:text-indigo-600 hover:bg-indigo-50 rounded-lg transition"
                      title="Details"
                    >
                      <Eye className="w-3.5 h-3.5" />
                    </button>
                  </div>
                </div>
              </div>
            </div>
          ))}
        </div>
      ) : (
        // List View
        <div className="bg-white rounded-2xl border border-slate-200/80 overflow-hidden shadow-xs">
          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs">
              <thead className="bg-slate-50/70 border-b border-slate-100 text-slate-400 font-semibold uppercase tracking-wider text-[10px]">
                <tr>
                  <th className="py-3 px-4">File</th>
                  <th className="py-3 px-4">Size</th>
                  <th className="py-3 px-4">Category</th>
                  <th className="py-3 px-4">Integrity Hash</th>
                  <th className="py-3 px-4">Uploaded</th>
                  <th className="py-3 px-4 text-right">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {filteredAndSortedFiles.map((file) => (
                  <tr
                    key={file.fileId}
                    onClick={() => setSelectedFileForDetails(file)}
                    className="hover:bg-slate-50/60 transition cursor-pointer"
                  >
                    <td className="py-3 px-4">
                      <div className="flex items-center gap-2.5">
                        <div className="p-1.5 bg-slate-100 rounded-lg shrink-0">
                          {getCategoryIcon(file.category)}
                        </div>
                        <div className="min-w-0">
                          <p className="font-bold text-slate-800 truncate max-w-xs">{file.originalFilename}</p>
                          <span className="font-mono text-[10px] text-slate-400">{file.fileId}</span>
                        </div>
                      </div>
                    </td>
                    <td className="py-3 px-4 font-mono text-slate-600">{formatBytes(file.size)}</td>
                    <td className="py-3 px-4">
                      <span className="capitalize px-2 py-0.5 bg-slate-100 rounded-md text-[11px] font-medium text-slate-600">
                        {file.category}
                      </span>
                    </td>
                    <td className="py-3 px-4 font-mono text-[11px] text-slate-500 max-w-[140px] truncate">
                      {file.sha256.slice(0, 16)}…
                    </td>
                    <td className="py-3 px-4 text-slate-500 whitespace-nowrap">{formatDate(file.uploadedAt)}</td>
                    <td className="py-3 px-4 text-right">
                      <div className="flex items-center justify-end gap-1">
                        <button
                          onClick={(e) => handleQuickDownload(e, file)}
                          className="p-1.5 text-slate-400 hover:text-indigo-600 hover:bg-indigo-50 rounded-lg transition"
                          title="Download"
                        >
                          <Download className="w-4 h-4" />
                        </button>
                        <button
                          onClick={(e) => {
                            e.stopPropagation();
                            setSelectedFileForDetails(file);
                          }}
                          className="p-1.5 text-slate-400 hover:text-indigo-600 hover:bg-indigo-50 rounded-lg transition"
                          title="Details"
                        >
                          <Eye className="w-4 h-4" />
                        </button>
                      </div>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {/* Upload Modal */}
      <FileUploadModal
        isOpen={uploadModalOpen}
        onClose={() => setUploadModalOpen(false)}
        onUploadSuccess={(newFile) => {
          setFiles((prev) => [newFile, ...prev]);
          if (onNotify) onNotify(`File secured: ${newFile.originalFilename}`);
        }}
      />

      {/* Details Modal */}
      <FileDetailsModal
        file={selectedFileForDetails}
        isOpen={!!selectedFileForDetails}
        onClose={() => setSelectedFileForDetails(null)}
        onDeleteSuccess={(deletedId) => {
          setFiles((prev) => prev.filter((f) => f.fileId !== deletedId));
          if (onNotify) onNotify('File deleted and audit block sealed.');
        }}
      />
    </div>
  );
}
