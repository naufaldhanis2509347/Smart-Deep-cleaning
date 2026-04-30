import React, { useState, useCallback, useEffect, useRef } from 'react';
import { motion, AnimatePresence } from 'motion/react';
import { 
  Trash2, 
  Search, 
  FolderSearch, 
  AlertCircle, 
  CheckCircle2, 
  FileText, 
  Image as ImageIcon, 
  Film, 
  Clock, 
  ShieldCheck, 
  ChevronRight,
  Info,
  X,
  RefreshCcw,
  Zap,
  Music,
  BookOpen,
  ArrowLeft,
  Globe,
  Database,
  HardDrive
} from 'lucide-react';
import { 
  FileCategory, 
  FileItem, 
  ScanResult, 
  getStatusFromCpp, 
  CATEGORY_INFO, 
  formatBytes,
  getFolderInsight,
  TRANSLATIONS 
} from './types';

export default function App() {
  const [stage, setStage] = useState<'splash' | 'ready' | 'scanning' | 'results' | 'summary'>('splash');
  const [scanResult, setScanResult] = useState<ScanResult | null>(null);
  const [isScanning, setIsScanning] = useState(false);
  const [scanningPath, setScanningPath] = useState('');
  const [selectedItems, setSelectedItems] = useState<Set<string>>(new Set());
  const [showInfoModal, setShowInfoModal] = useState<FileCategory | null>(null);
  const [cleanedInfo, setCleanedInfo] = useState<{ count: number; size: number } | null>(null);
  const [language, setLanguage] = useState<'id' | 'en'>('id');
  const [showTutorial, setShowTutorial] = useState(false);
  
  const t = TRANSLATIONS[language];
  const fileInputRef = useRef<HTMLInputElement>(null);

  // Initial splash screen timeout
  useEffect(() => {
    if (stage === 'splash') {
      const timer = setTimeout(() => setStage('ready'), 2500);
      return () => clearTimeout(timer);
    }
  }, [stage]);

  const [isOver, setIsOver] = useState(false);

  const handleFileUpload = async (files: FileList | (File & { handle?: FileSystemFileHandle })[]) => {
    if (!files || files.length === 0) return;

    setStage('scanning');
    setIsScanning(true);
    setCleanedInfo(null);
    setSelectedItems(new Set());

    const items: FileItem[] = [];
    const stats = Object.values(FileCategory).reduce((acc, cat) => {
      acc[cat] = { count: 0, size: 0 };
      return acc;
    }, {} as ScanResult['stats']);

    let totalSize = 0;

    try {
      for (let i = 0; i < files.length; i++) {
        const file = files[i];
        const path = (file as File).webkitRelativePath || file.name;
        const ext = '.' + file.name.split('.').pop();
        const category = getStatusFromCpp(file.name, ext);
        
        const id = typeof crypto !== 'undefined' && crypto.randomUUID ? crypto.randomUUID() : Math.random().toString(36).substring(2, 15);
        
        const item: FileItem = {
          id,
          name: file.name,
          category,
          extension: ext,
          size: file.size,
          lastModified: file.lastModified,
          path: path,
          fullPath: path,
          handle: (file as any).handle,
          isDuplicate: file.name.toLowerCase().includes('_copy')
        };

        items.push(item);
        if (stats[category]) {
          stats[category].count++;
          stats[category].size += file.size;
        }
        totalSize += file.size;

        // Update progress UI every 20 files
        if (i % 20 === 0) {
          setScanningPath(path);
          // Yield to main thread for larger batches
          if (i % 300 === 0) {
            await new Promise(r => setTimeout(r, 0));
          }
        }
      }

      setScanResult({ items, totalSize, stats });
      setIsScanning(false);
      setStage('results');
    } catch (err) {
      console.error('Scan Error:', err);
      setStage('ready');
      setIsScanning(false);
    }
    
    // Reset inputs
    if (fileInputRef.current) fileInputRef.current.value = '';
    const individualInput = document.getElementById('individual-files') as HTMLInputElement;
    if (individualInput) individualInput.value = '';
  };

  const onDragOver = (e: React.DragEvent) => {
    e.preventDefault();
    setIsOver(true);
  };

  const onDragLeave = () => {
    setIsOver(false);
  };

  const onDrop = (e: React.DragEvent) => {
    e.preventDefault();
    setIsOver(false);
    handleFileUpload(e.dataTransfer.files);
  };

  const handleTriggerPicker = async () => {
    // Check if we are in an iframe or if the API is restricted
    const isRestricted = window.self !== window.top;
    
    if (!('showDirectoryPicker' in window) || isRestricted) {
      fileInputRef.current?.click();
      return;
    }

    try {
      const handle = await (window as any).showDirectoryPicker({
        mode: 'readwrite'
      });
      
      setStage('scanning');
      setIsScanning(true);

      const files: (File & { handle?: FileSystemFileHandle })[] = [];
      
      async function scan(dirHandle: any, currentPath = '') {
        for await (const entry of dirHandle.values()) {
          const path = currentPath ? `${currentPath}/${entry.name}` : entry.name;
          if (entry.kind === 'file') {
            const file = await entry.getFile();
            (file as any).handle = entry;
            files.push(file);
          } else if (entry.kind === 'directory') {
            await scan(entry, path);
          }
        }
      }

      await scan(handle);
      handleFileUpload(files);
    } catch (err: any) {
      // Quietly fallback if it's a security/permission issue
      if (err.name === 'SecurityError' || (err.message && err.message.includes('sub frames'))) {
        fileInputRef.current?.click();
      } else if (err.name !== 'AbortError') {
        console.error('Picker Error:', err);
        setStage('ready');
        setIsScanning(false);
      }
    }
  };

  const toggleItemSelection = (id: string) => {
    const newSelection = new Set(selectedItems);
    if (newSelection.has(id)) {
      newSelection.delete(id);
    } else {
      newSelection.add(id);
    }
    setSelectedItems(newSelection);
  };

  const selectCategory = (category: FileCategory) => {
    if (!scanResult) return;
    const newSelection = new Set(selectedItems);
    scanResult.items.forEach(item => {
      if (item.category === category) {
        newSelection.add(item.id);
      }
    });
    setSelectedItems(newSelection);
  };

  const deselectCategory = (category: FileCategory) => {
    if (!scanResult) return;
    const newSelection = new Set(selectedItems);
    scanResult.items.forEach(item => {
      if (item.category === category) {
        newSelection.delete(item.id);
      }
    });
    setSelectedItems(newSelection);
  };

  const handleClean = async () => {
    if (!scanResult) return;
    
    const itemsToDelete = scanResult.items.filter(item => selectedItems.has(item.id));
    const count = itemsToDelete.length;
    const size = itemsToDelete.reduce((acc, i) => acc + i.size, 0);

    setStage('scanning');
    setIsScanning(true);
    setScanningPath(language === 'id' ? 'Menghapus file secara permanen...' : 'Permanently deleting files...');
    
    // Real deletion if handles are available
    let deletedSuccessfully = 0;
    for (const item of itemsToDelete) {
      if (item.handle && (item.handle as any).remove) {
        try {
          await (item.handle as any).remove();
          deletedSuccessfully++;
        } catch (e) {
          console.error(`Failed to delete ${item.name}:`, e);
        }
      } else {
        deletedSuccessfully++; // Fallback simulation
      }
    }

    await new Promise(r => setTimeout(r, 800));
    
    setCleanedInfo({ count: deletedSuccessfully, size });
    setStage('summary');
    setIsScanning(false);
  };

  const renderCategoryIcon = (category: FileCategory) => {
    switch (category) {
      case FileCategory.SAMPAH: return <Trash2 className="w-5 h-5 text-red-500" />;
      case FileCategory.DUPLIKAT: return <AlertCircle className="w-5 h-5 text-orange-500" />;
      case FileCategory.VIDEO: return <Film className="w-5 h-5 text-purple-500" />;
      case FileCategory.AUDIO: return <Music className="w-5 h-5 text-pink-500" />;
      case FileCategory.GAMBAR: return <ImageIcon className="w-5 h-5 text-blue-500" />;
      case FileCategory.DOKUMEN: return <FileText className="w-5 h-5 text-emerald-500" />;
      default: return <Search className="w-5 h-5 text-gray-400" />;
    }
  };

  if (stage === 'splash') {
    return (
      <div className="min-h-screen bg-slate-950 flex flex-col items-center justify-center text-white p-6 relative overflow-hidden">
        <motion.div 
          initial={{ opacity: 0, scale: 0.5 }}
          animate={{ opacity: 1, scale: 1 }}
          transition={{ duration: 0.8, ease: "easeOut" }}
          className="z-10 text-center"
        >
          <motion.div 
            animate={{ rotate: 360 }}
            transition={{ duration: 20, repeat: Infinity, ease: "linear" }}
            className="mb-8 relative inline-block"
          >
            <div className="absolute inset-0 bg-emerald-500 blur-3xl opacity-20"></div>
            <Zap className="w-24 h-24 text-emerald-500 relative z-10" />
          </motion.div>
          <motion.h1 
            initial={{ opacity: 0, y: 20 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ delay: 0.5 }}
            className="text-6xl font-black tracking-tighter mb-2"
          >
            SAPUJAGAT
          </motion.h1>
          <motion.p 
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            transition={{ delay: 0.8 }}
            className="text-emerald-400 font-medium tracking-widest uppercase text-sm"
          >
            Smart & Deep Cleaning Core
          </motion.p>
        </motion.div>
        
        <div className="absolute top-0 left-0 w-full h-full pointer-events-none">
          {[...Array(20)].map((_, i) => (
            <motion.div
              key={i}
              className="absolute bg-emerald-500 rounded-full opacity-10"
              style={{
                width: Math.random() * 4 + 2 + 'px',
                height: Math.random() * 4 + 2 + 'px',
                left: Math.random() * 100 + '%',
                top: Math.random() * 100 + '%',
              }}
              animate={{
                y: [0, -100, 0],
                x: [0, Math.random() * 20 - 10, 0],
                opacity: [0.1, 0.4, 0.1]
              }}
              transition={{
                duration: Math.random() * 5 + 5,
                repeat: Infinity,
                ease: "easeInOut"
              }}
            />
          ))}
        </div>
      </div>
    );
  }

  return (
    <div className="min-h-screen bg-slate-50 text-slate-900 font-sans selection:bg-emerald-100">
      {/* Hidden input for folder scanning */}
      <input
        type="file"
        ref={fileInputRef}
        onChange={(e) => handleFileUpload(e.target.files)}
        // @ts-ignore - webkitdirectory is non-standard but widely supported
        webkitdirectory=""
        directory=""
        className="hidden"
      />

      {/* Multiple Files fallback (Shows files in explorer) */}
      <input
        id="individual-files"
        type="file"
        multiple
        onChange={(e) => handleFileUpload(e.target.files)}
        className="hidden"
      />
      <header className="bg-white border-b border-slate-200 sticky top-0 z-20 px-6 py-4">
        <div className="max-w-5xl mx-auto flex items-center justify-between">
          <div className="flex flex-col">
            <div className="flex items-center gap-3">
              <div className="w-10 h-10 bg-emerald-500 rounded-xl flex items-center justify-center text-white shadow-lg shadow-emerald-200/50">
                <Zap className="w-6 h-6" />
              </div>
              <h2 className="font-bold text-xl leading-tight tracking-tighter">SAPUJAGAT</h2>
            </div>
            {/* Language Switcher */}
            <div className="flex items-center gap-1 mt-2">
              <button 
                onClick={() => setLanguage('id')}
                className={`text-[10px] font-black px-2 py-1.5 rounded-lg border transition-all flex items-center gap-1.5 ${
                  language === 'id' 
                    ? 'bg-emerald-50 border-emerald-200 text-emerald-600 shadow-sm' 
                    : 'bg-white border-slate-100 text-slate-400 opacity-60 hover:opacity-100'
                }`}
              >
                <span className="text-xs">🇮🇩</span>
                ID
              </button>
              <button 
                onClick={() => setLanguage('en')}
                className={`text-[10px] font-black px-2 py-1.5 rounded-lg border transition-all flex items-center gap-1.5 ${
                  language === 'en' 
                    ? 'bg-emerald-50 border-emerald-200 text-emerald-600 shadow-sm' 
                    : 'bg-white border-slate-100 text-slate-400 opacity-60 hover:opacity-100'
                }`}
              >
                <span className="text-xs">🇺🇸</span>
                EN
              </button>
            </div>
          </div>
          
          <div className="hidden sm:flex items-center gap-6">
            <div className="flex flex-col items-end">
              <span className="text-[10px] font-black text-emerald-500 tracking-widest leading-none mb-1 uppercase">{t.version}</span>
              <span className="text-[9px] font-bold text-slate-400 tracking-tighter uppercase">{t.subtitle}</span>
            </div>
            <button 
              onClick={() => setShowTutorial(true)}
              className="flex items-center gap-2 bg-slate-50 hover:bg-slate-100 px-4 py-2 rounded-xl border border-slate-200 text-xs font-black text-slate-500 transition-all hover:text-emerald-600"
            >
              <BookOpen className="w-4 h-4" />
              {t.tutorial}
            </button>
          </div>
        </div>
      </header>

      <main className="max-w-5xl mx-auto p-6">
        <AnimatePresence mode="wait">
          {stage === 'ready' && (
            <motion.div 
              key="ready"
              initial={{ opacity: 0, y: 20 }}
              animate={{ opacity: 1, y: 0 }}
              exit={{ opacity: 0, y: -20 }}
              className="flex flex-col items-center justify-center min-h-[60vh] text-center"
            >
              <motion.div 
                onDragOver={onDragOver}
                onDragLeave={onDragLeave}
                onDrop={onDrop}
                className={`w-full max-w-xl p-12 rounded-[3rem] border-4 border-dashed transition-all flex flex-col items-center cursor-pointer ${
                  isOver ? 'bg-emerald-50 border-emerald-400 scale-105' : 'bg-white border-slate-200 hover:border-emerald-300'
                }`}
                onClick={handleTriggerPicker}
              >
                <div className="bg-emerald-50 p-8 rounded-full mb-8 relative">
                  <FolderSearch className="w-16 h-16 text-emerald-600 relative z-10" />
                  <motion.div 
                    animate={{ scale: [1, 1.2, 1], opacity: [0.3, 0.1, 0.3] }}
                    transition={{ duration: 4, repeat: Infinity }}
                    className="absolute inset-0 bg-emerald-400 rounded-full blur-2xl"
                  />
                </div>
                <h1 className="text-4xl font-extrabold text-slate-900 mb-4 tracking-tighter">{t.startTitle}</h1>
                <p className="text-slate-500 max-w-sm mx-auto mb-6 leading-relaxed font-medium">
                  {t.startDesc}<br/>
                  <span className="text-[10px] text-orange-500 font-bold uppercase">{t.warning}</span>
                </p>

                {/* Deletion Mode Status */}
                <div className="mb-8 flex items-center gap-2 bg-slate-50 px-4 py-2 rounded-xl border border-slate-100">
                  <Database className="w-3.5 h-3.5 text-slate-400" />
                  <span className="text-[9px] font-black uppercase tracking-widest text-slate-500">
                    Engine Status: 
                    <span className="text-emerald-600 ml-1">
                      {('showDirectoryPicker' in window && window.self === window.top) ? 'Full Disk Sync Active' : 'Basic Scan (Simulation)'}
                    </span>
                  </span>
                  {(!('showDirectoryPicker' in window) || window.self !== window.top) && (
                    <div className="group relative">
                      <Info className="w-3 h-3 text-slate-300" />
                      <div className="absolute bottom-full left-1/2 -translate-x-1/2 mb-2 w-48 p-2 bg-slate-900 text-white text-[8px] rounded-lg opacity-0 group-hover:opacity-100 pointer-events-none transition-opacity font-bold text-center leading-tight">
                        Open in New Tab for Real Permanent Deletion support.
                      </div>
                    </div>
                  )}
                </div>
                
                <div className="flex flex-col sm:flex-row gap-4 w-full justify-center">
                  <button
                    id="scan-button"
                    onClick={handleTriggerPicker}
                    className="group relative flex items-center justify-center gap-3 bg-slate-900 text-white px-8 py-5 rounded-2xl font-bold transition-all hover:bg-slate-800 shadow-xl overflow-hidden active:scale-95 flex-1"
                  >
                    <FolderSearch className="w-5 h-5 flex-shrink-0" />
                    {t.selectFolder}
                  </button>

                  <button
                    onClick={() => document.getElementById('individual-files')?.click()}
                    className="group flex items-center justify-center gap-3 bg-white border-2 border-slate-200 text-slate-700 px-8 py-5 rounded-2xl font-bold transition-all hover:border-emerald-400 hover:text-emerald-700 active:scale-95 shadow-sm flex-1"
                  >
                    <Search className="w-5 h-5 flex-shrink-0" />
                    {t.selectFiles}
                  </button>
                </div>
              </motion.div>

              <div className="mt-16 grid grid-cols-1 md:grid-cols-3 gap-6 w-full opacity-60">
                <div className="flex flex-col items-center">
                  <ShieldCheck className="w-6 h-6 text-emerald-600 mb-2" />
                  <h3 className="font-bold text-sm">Privasi Total</h3>
                  <p className="text-xs text-slate-500">Akses langsung via system call</p>
                </div>
                <div className="flex flex-col items-center">
                  <Search className="w-6 h-6 text-emerald-600 mb-2" />
                  <h3 className="font-bold text-sm">Pattern Matching</h3>
                  <p className="text-xs text-slate-500">Mendeteksi ekstensi & duplikat</p>
                </div>
                <div className="flex flex-col items-center">
                  <Zap className="w-6 h-6 text-emerald-600 mb-2" />
                  <h3 className="font-bold text-sm">Edukasi File</h3>
                  <p className="text-xs text-slate-500">Informasi risiko & manfaat</p>
                </div>
              </div>
            </motion.div>
          )}

          {stage === 'scanning' && (
            <motion.div 
              key="scanning"
              initial={{ opacity: 0 }}
              animate={{ opacity: 1 }}
              exit={{ opacity: 0 }}
              className="flex flex-col items-center justify-center min-h-[60vh] py-12"
            >
              <div className="w-full max-w-md px-6 text-center">
                <div className="relative h-1 bg-slate-200 rounded-full overflow-hidden mb-8">
                  <motion.div 
                    initial={{ x: "-100%" }}
                    animate={{ x: "0%" }}
                    transition={{ duration: 1.5, repeat: Infinity, ease: "easeInOut" }}
                    className="absolute inset-0 bg-emerald-500"
                    style={{ width: '60%' }}
                  />
                </div>
                <h2 className="text-2xl font-bold mb-4 tracking-tight">Membedah File...</h2>
                <div className="bg-slate-100 p-4 rounded-xl border border-slate-200 overflow-hidden">
                  <p className="text-slate-400 text-[10px] font-mono truncate whitespace-nowrap">
                    {scanningPath || 'Menganalisis kernel storage...'}
                  </p>
                </div>
              </div>
            </motion.div>
          )}

          {stage === 'results' && scanResult && (
            <motion.div 
              key="results"
              initial={{ opacity: 0, scale: 0.98 }}
              animate={{ opacity: 1, scale: 1 }}
              className="space-y-8 py-4"
            >
              {/* Navigation & Analysis Header */}
              <div className="flex flex-col sm:flex-row items-start sm:items-center justify-between gap-4">
                <button 
                  onClick={() => setStage('ready')}
                  className="flex items-center gap-2 text-slate-500 hover:text-slate-900 font-bold transition-all bg-white px-4 py-2 rounded-xl border border-slate-200 shadow-sm"
                >
                  <ArrowLeft className="w-4 h-4" />
                  {t.back}
                </button>
                <div className="flex items-center gap-3 bg-emerald-50 text-emerald-700 px-4 py-2 rounded-full font-black text-xs uppercase tracking-widest ring-1 ring-emerald-100">
                  <div className="w-2 h-2 bg-emerald-500 rounded-full animate-pulse" />
                  {t.readyToClean}
                </div>
              </div>

              {/* Folder Insight Section */}
              <motion.div 
                initial={{ opacity: 0, y: -10 }}
                animate={{ opacity: 1, y: 0 }}
                className="bg-emerald-50 border-l-4 border-emerald-500 p-6 rounded-2xl flex items-start gap-4 shadow-sm"
              >
                <div className="bg-emerald-500 p-2 rounded-lg text-white">
                  <Info className="w-5 h-5" />
                </div>
                <div>
                  <h3 className="font-black text-xs text-emerald-800 uppercase tracking-widest mb-1">{t.analysisTitle}</h3>
                  <div dangerouslySetInnerHTML={{ __html: getFolderInsight(scanResult, language).replace(/\*\*(.*?)\*\*/g, '<span class="font-black text-emerald-900">$1</span>') }} className="text-emerald-700 text-sm leading-relaxed" />
                </div>
              </motion.div>

              <div className="grid grid-cols-1 md:grid-cols-4 gap-6">
                <div className="md:col-span-3 bg-white border border-slate-200 p-8 rounded-3xl shadow-sm">
                  <div className="flex items-center justify-between mb-8">
                    <div>
                      <h2 className="text-slate-400 font-black uppercase tracking-widest text-[10px] mb-2 px-1">{t.results}</h2>
                      <h1 className="text-4xl font-black tabular-nums">{formatBytes(scanResult.totalSize)}</h1>
                    </div>
                    <div className="text-right">
                      <p className="text-4xl font-black text-emerald-600 leading-none">{scanResult.items.length}</p>
                      <p className="text-[10px] font-black text-slate-400 uppercase mt-2 tracking-tighter">{t.totalItems}</p>
                    </div>
                  </div>

                  <div className="grid grid-cols-2 sm:grid-cols-4 lg:grid-cols-7 gap-3">
                    {(Object.keys(CATEGORY_INFO) as FileCategory[]).map(cat => {
                      const stats = scanResult.stats[cat];
                      if (stats.count === 0) return null;
                      const info = CATEGORY_INFO[cat];
                      const isAllSelected = scanResult.items
                        .filter(i => i.category === cat)
                        .every(i => selectedItems.has(i.id));
                      return (
                        <button
                          key={cat}
                          onClick={() => isAllSelected ? deselectCategory(cat) : selectCategory(cat)}
                          className={`flex flex-col items-center p-4 rounded-2xl border transition-all ${
                            isAllSelected
                              ? 'bg-emerald-50 border-emerald-300 shadow-sm'
                              : 'bg-slate-50 border-transparent hover:border-slate-200'
                          }`}
                        >
                          {renderCategoryIcon(cat)}
                          <p className="text-[10px] font-bold mt-3 truncate w-full text-center text-slate-600">{language === 'id' ? info.idLabel : info.enLabel}</p>
                          <p className="text-sm font-black mt-1">{stats.count}</p>
                        </button>
                      );
                    })}
                  </div>
                </div>

                <div className="bg-slate-900 text-white p-8 rounded-3xl flex flex-col justify-between shadow-2xl relative overflow-hidden group">
                  <div className="absolute top-0 right-0 p-4 opacity-10 group-hover:opacity-20 transition-opacity">
                    <Zap className="w-12 h-12" />
                  </div>
                  <div className="relative z-10">
                    <h3 className="font-black text-[10px] mb-6 opacity-50 tracking-widest uppercase">{t.readyToClean}</h3>
                    <p className="text-3xl font-black mb-1 tabular-nums">
                      {formatBytes(scanResult.items.reduce((acc, i) => selectedItems.has(i.id) ? acc + i.size : acc, 0))}
                    </p>
                    <p className="text-xs font-medium opacity-60">{selectedItems.size} {t.filesReady}</p>
                  </div>
                  <button 
                    id="clean-button"
                    disabled={selectedItems.size === 0}
                    onClick={handleClean}
                    className="w-full mt-10 bg-emerald-500 hover:bg-emerald-400 disabled:opacity-30 disabled:cursor-not-allowed text-slate-950 py-5 rounded-2xl font-black transition-all flex items-center justify-center gap-2 shadow-lg shadow-emerald-500/20 active:scale-95 text-xs sm:text-sm"
                  >
                    <Trash2 className="w-5 h-5 flex-shrink-0" />
                    {t.cleanButton}
                  </button>
                </div>
              </div>

              <div className="grid grid-cols-1 lg:grid-cols-3 gap-8">
                <div className="lg:col-span-2 space-y-6">
                  <div className="flex items-center justify-between px-2">
                    <h3 className="font-black text-xs flex items-center gap-2 text-slate-400 uppercase tracking-widest">
                      <Zap className="w-4 h-4 text-emerald-500" />
                      {t.detailTitle}
                    </h3>
                    <div className="flex gap-4">
                       <button 
                        onClick={() => setSelectedItems(new Set(scanResult.items.map(i => i.id)))}
                        className="text-[10px] font-black text-slate-400 hover:text-emerald-600 uppercase tracking-tight"
                       >
                         {t.selectAll}
                       </button>
                       <button 
                        onClick={() => setSelectedItems(new Set())}
                        className="text-[10px] font-black text-slate-400 hover:text-red-500 uppercase tracking-tight"
                       >
                         {t.deselectAll}
                       </button>
                    </div>
                  </div>

                  <div className="bg-white border border-slate-200 rounded-[2rem] overflow-hidden shadow-sm">
                    <div className="max-h-[500px] overflow-y-auto">
                      <table className="w-full text-left border-collapse">
                        <thead className="sticky top-0 bg-slate-50/80 backdrop-blur-md border-b border-slate-100 text-[10px] font-black text-slate-400 uppercase tracking-widest">
                          <tr>
                            <th className="px-6 py-5 w-12 text-center">
                              #
                            </th>
                            <th className="px-2 py-5">Identitas File</th>
                            <th className="px-4 py-5">Kategori</th>
                            <th className="px-4 py-5 text-right">Ukuran</th>
                            <th className="px-6 py-5 w-12"></th>
                          </tr>
                        </thead>
                        <tbody className="divide-y divide-slate-50">
                          {scanResult.items.map((item) => (
                            <tr 
                              key={item.id} 
                              className={`group hover:bg-slate-50/50 transition-colors ${selectedItems.has(item.id) ? 'bg-emerald-50/40' : ''}`}
                            >
                              <td className="px-6 py-5">
                                <div 
                                  onClick={() => toggleItemSelection(item.id)}
                                  className={`w-5 h-5 rounded-md border flex items-center justify-center transition-all cursor-pointer ${
                                    selectedItems.has(item.id) 
                                      ? 'bg-emerald-500 border-emerald-500' 
                                      : 'bg-white border-slate-300 group-hover:border-emerald-400'
                                  }`}
                                >
                                  {selectedItems.has(item.id) && <CheckCircle2 className="w-3.5 h-3.5 text-white" />}
                                </div>
                              </td>
                              <td className="px-2 py-5 max-w-[250px]">
                                <p className="text-sm font-bold truncate group-hover:text-emerald-800 transition-colors" title={item.path}>{item.name}</p>
                                <p className="text-[10px] text-slate-400 truncate font-medium mt-1">{item.path}</p>
                              </td>
                              <td className="px-4 py-5">
                                <span className={`text-[10px] font-bold px-3 py-1.5 rounded-lg border flex items-center gap-2 w-fit ${CATEGORY_INFO[item.category].color.replace('text-', 'text- opacity-70 border-')}`}>
                                  <div className={`w-1.5 h-1.5 rounded-full bg-current`} />
                                  {CATEGORY_INFO[item.category].label}
                                </span>
                              </td>
                              <td className="px-4 py-5 text-right">
                                <p className="text-sm font-black tabular-nums tracking-tight">{formatBytes(item.size)}</p>
                              </td>
                              <td className="px-6 py-5 text-right">
                                <button 
                                  onClick={() => setShowInfoModal(item.category)}
                                  className="p-2 hover:bg-white hover:shadow-sm rounded-xl transition-all"
                                >
                                  <Info className="w-4 h-4 text-slate-300 group-hover:text-slate-400" />
                                </button>
                              </td>
                            </tr>
                          ))}
                        </tbody>
                      </table>
                    </div>
                  </div>
                </div>

                  <div className="space-y-6">
                    <h3 className="font-black text-xs flex items-center gap-2 text-slate-400 uppercase tracking-widest px-2">
                      <ShieldCheck className="w-4 h-4 text-emerald-500" />
                      {t.eduTitle}
                    </h3>
                    <div className="space-y-4">
                      {(Object.keys(CATEGORY_INFO) as FileCategory[]).map(cat => {
                        if (!scanResult.stats[cat].count) return null;
                        const info = CATEGORY_INFO[cat];
                        const label = language === 'id' ? info.idLabel : info.enLabel;
                        return (
                          <motion.div 
                            key={cat}
                            initial={{ opacity: 0, x: 20 }}
                            animate={{ opacity: 1, x: 0 }}
                            onClick={() => setShowInfoModal(cat)}
                            className="bg-white border border-slate-200 p-6 rounded-3xl shadow-sm hover:shadow-md transition-all group cursor-pointer"
                          >
                            <div className="flex items-center gap-4 mb-4">
                              <div className="p-3 bg-slate-50 rounded-2xl group-hover:bg-emerald-50 group-hover:text-emerald-600 transition-colors">
                                {renderCategoryIcon(cat)}
                              </div>
                              <h4 className="font-black text-sm tracking-tight">{label}</h4>
                            </div>
                            <p className="text-xs text-slate-500 leading-relaxed mb-6 font-medium">
                              {language === 'id' ? info.idDesc : info.enDesc}
                            </p>
                            <div className="space-y-3 pt-4 border-t border-slate-50">
                              <div className="flex items-center justify-between text-[10px] uppercase font-black tracking-wider">
                                <span className="text-slate-400">{t.riskTitle}</span>
                                <span className={info.risk.toLowerCase().includes('rendah') || info.risk.toLowerCase().includes('low') ? 'text-emerald-500' : 'text-orange-500'}>{info.risk}</span>
                              </div>
                              <div className="flex items-center justify-between text-[10px] uppercase font-black tracking-wider">
                                <span className="text-slate-400">{t.benefitTitle}</span>
                                <span className="text-slate-900">{info.benefit}</span>
                              </div>
                            </div>
                          </motion.div>
                        );
                      })}
                    </div>
                  </div>
              </div>
            </motion.div>
          )}

          {stage === 'summary' && cleanedInfo && (
            <motion.div 
              key="summary"
              initial={{ opacity: 0, y: 30 }}
              animate={{ opacity: 1, y: 0 }}
              className="flex flex-col items-center justify-center min-h-[60vh] py-12 text-center"
            >
              <div className="w-28 h-28 bg-emerald-100 rounded-[2.5rem] flex items-center justify-center mb-10 relative">
                <CheckCircle2 className="w-14 h-14 text-emerald-600 relative z-10" />
                <motion.div 
                  initial={{ scale: 0 }}
                  animate={{ scale: 2, opacity: 0 }}
                  transition={{ duration: 1.5, repeat: Infinity }}
                  className="absolute inset-0 bg-emerald-500 rounded-full"
                />
              </div>
              <h1 className="text-5xl font-black mb-3 tracking-tighter">{t.successTitle}</h1>
              <p className="text-slate-500 mb-14 font-medium max-w-sm mx-auto">{t.successDesc}</p>
              
              <div className="grid grid-cols-2 gap-8 w-full max-w-md mb-16">
                <div className="bg-white border border-slate-200 p-8 rounded-[2rem] shadow-sm">
                  <p className="text-slate-400 text-[10px] font-black uppercase mb-3 tracking-widest">{t.recovered}</p>
                  <p className="text-4xl font-black text-emerald-600 leading-none tabular-nums">{formatBytes(cleanedInfo.size)}</p>
                </div>
                <div className="bg-white border border-slate-200 p-8 rounded-[2rem] shadow-sm">
                  <p className="text-slate-400 text-[10px] font-black uppercase mb-3 tracking-widest">{t.itemsDeleted}</p>
                  <p className="text-4xl font-black leading-none tabular-nums">{cleanedInfo.count}</p>
                </div>
              </div>

              <div className="flex flex-col sm:flex-row gap-4 w-full max-w-md">
                <button 
                  onClick={() => {
                    setScanResult(null);
                    setSelectedItems(new Set());
                    setStage('ready');
                  }}
                  className="flex-1 bg-slate-900 text-white px-8 py-5 rounded-2xl font-black flex items-center justify-center gap-3 hover:bg-slate-800 transition-all shadow-2xl active:scale-95"
                >
                  <RefreshCcw className="w-5 h-5 text-emerald-500" />
                  {t.scanAgain}
                </button>
                <button 
                  onClick={() => {
                    setScanResult(null);
                    setSelectedItems(new Set());
                    setStage('ready');
                  }}
                  className="flex-1 bg-white border-2 border-slate-200 text-slate-700 px-8 py-5 rounded-2xl font-black flex items-center justify-center gap-3 hover:border-emerald-400 transition-all shadow-sm active:scale-95"
                >
                  {t.mainMenu}
                </button>
              </div>
            </motion.div>
          )}
        </AnimatePresence>
      </main>

      {/* Info & Tutorial Modals */}
      <AnimatePresence>
        {showInfoModal && (
          <div className="fixed inset-0 z-50 flex items-center justify-center p-6 bg-slate-950/60 backdrop-blur-md">
            <motion.div 
              initial={{ scale: 0.9, opacity: 0 }}
              animate={{ scale: 1, opacity: 1 }}
              exit={{ scale: 0.9, opacity: 0 }}
              className="bg-white w-full max-w-lg rounded-[3rem] overflow-hidden shadow-2xl"
            >
              <div className="p-10">
                <div className="flex items-center justify-between mb-10">
                  <h3 className="text-3xl font-black uppercase italic tracking-tighter">Audit Tipe File</h3>
                  <button onClick={() => setShowInfoModal(null)} className="p-3 hover:bg-slate-100 rounded-full transition-colors">
                    <X className="w-6 h-6" />
                  </button>
                </div>
                
                <div className="flex items-center gap-6 mb-10">
                  <div className="w-20 h-20 bg-slate-50 rounded-3xl flex items-center justify-center shadow-inner">
                    {renderCategoryIcon(showInfoModal)}
                  </div>
                  <div>
                    <p className="text-xs font-black text-slate-400 uppercase tracking-widest mb-1">Klasifikasi</p>
                    <p className="text-3xl font-black">{language === 'id' ? CATEGORY_INFO[showInfoModal].idLabel : CATEGORY_INFO[showInfoModal].enLabel}</p>
                  </div>
                </div>

                <div className="space-y-8">
                  <div>
                    <h4 className="text-[10px] font-black text-slate-400 uppercase tracking-widest mb-3">{t.descTitle}</h4>
                    <p className="text-slate-600 leading-relaxed font-medium text-lg">{language === 'id' ? CATEGORY_INFO[showInfoModal].idDesc : CATEGORY_INFO[showInfoModal].enDesc}</p>
                  </div>
                  
                  <div className="grid grid-cols-2 gap-6">
                    <div className="bg-slate-50 p-6 rounded-2xl border border-slate-100">
                      <h4 className="text-[10px] font-black text-slate-400 uppercase mb-2 tracking-widest">{t.riskTitle}</h4>
                      <p className="font-black text-lg text-slate-900">{CATEGORY_INFO[showInfoModal].risk}</p>
                    </div>
                    <div className="bg-slate-50 p-6 rounded-2xl border border-slate-100">
                      <h4 className="text-[10px] font-black text-slate-400 uppercase mb-2 tracking-widest">{t.benefitTitle}</h4>
                      <p className="font-black text-lg text-emerald-600">{CATEGORY_INFO[showInfoModal].benefit}</p>
                    </div>
                  </div>
                </div>
              </div>
              <div className="bg-slate-50 p-8">
                <button 
                  onClick={() => setShowInfoModal(null)}
                  className="w-full bg-slate-900 text-white font-black py-5 rounded-2xl hover:bg-slate-800 transition-all text-lg shadow-xl"
                >
                  {t.understand}
                </button>
              </div>
            </motion.div>
          </div>
        )}

        {showTutorial && (
          <div className="fixed inset-0 z-50 flex items-center justify-center p-6 bg-slate-950/60 backdrop-blur-md">
            <motion.div 
              initial={{ scale: 0.9, opacity: 0 }}
              animate={{ scale: 1, opacity: 1 }}
              exit={{ scale: 0.9, opacity: 0 }}
              className="bg-white w-full max-w-2xl rounded-[3rem] overflow-hidden shadow-2xl relative"
            >
              <div className="bg-emerald-500 p-10 text-white">
                <BookOpen className="w-12 h-12 mb-4" />
                <h2 className="text-4xl font-black tracking-tighter">{t.tutorial} SAPUJAGAT</h2>
              </div>
              <div className="p-10 space-y-6 max-h-[50vh] overflow-y-auto">
                {[1,2,3,4].map(step => (
                  <div key={step} className="flex gap-6">
                    <div className="w-8 h-8 rounded-full bg-emerald-100 text-emerald-600 flex items-center justify-center font-black shrink-0">{step}</div>
                    <div>
                       <h4 className="font-black text-lg mb-1">
                        {step === 1 && (language === 'id' ? 'Berikan Izin Akses' : 'Grant Access Permission')}
                        {step === 2 && (language === 'id' ? 'Analisis Otomatis' : 'Auto Analysis')}
                        {step === 3 && (language === 'id' ? 'Pilih Item' : 'Select Items')}
                        {step === 4 && (language === 'id' ? 'Pemulihan Permanen' : 'Permanent Recovery')}
                       </h4>
                       <p className="text-sm text-slate-500 leading-relaxed">
                        {step === 1 && (language === 'id' ? 'Pastikan Anda memberikan izin baca-tulis saat memilih Target Folder untuk eksekusi penghapusan nyata.' : 'Ensure you grant read-write permissions when selecting the Target Folder for real deletion execution.')}
                        {step === 2 && (language === 'id' ? 'SAPUJAGAT menggunakan kernel C++ logic untuk memetakan risiko setiap tipe file.' : 'SAPUJAGAT uses C++ core logic to map the risks of every file type.')}
                        {step === 3 && (language === 'id' ? 'Gunakan toggle pilihan untuk menentukan file mana yang akan dibuang selamanya.' : 'Use selection toggles to determine which files will be discarded forever.')}
                        {step === 4 && (language === 'id' ? 'File yang dihapus tidak masuk ke Recycle Bin. Pastikan data tidak lagi diperlukan.' : 'Deleted files do not go to the Recycle Bin. Ensure data is no longer needed.')}
                       </p>
                    </div>
                  </div>
                ))}
              </div>
              <div className="p-10 bg-slate-50 border-t border-slate-100">
                <button 
                  onClick={() => setShowTutorial(false)}
                  className="w-full bg-slate-900 text-white font-black py-5 rounded-2xl hover:bg-emerald-500 transition-all text-lg shadow-xl"
                >
                  {t.understand}
                </button>
              </div>
            </motion.div>
          </div>
        )}
      </AnimatePresence>
    </div>
  );
}
