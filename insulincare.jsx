import React, { useState, useEffect, useRef } from 'react';
import { initializeApp } from 'firebase/app';
import { getAuth, signInAnonymously, signInWithCustomToken, onAuthStateChanged } from 'firebase/auth';
import { getFirestore, collection, doc, setDoc, onSnapshot, deleteDoc } from 'firebase/firestore';
import { 
  Dumbbell, 
  Utensils, 
  Moon, 
  Flame, 
  CheckCircle2, 
  XCircle, 
  Info, 
  ChevronRight, 
  Clock, 
  Zap, 
  Check, 
  RotateCcw, 
  Camera, 
  Search, 
  Loader2, 
  AlertCircle,
  Waves,
  Bike,
  Wind,
  Calendar,
  Save,
  ExternalLink,
  Sparkles,
  ArrowRight,
  Ban,
  History,
  X,
  Trash2
} from 'lucide-react';

// --- FIREBASE CONFIGURATION ---
const firebaseConfig = JSON.parse(__firebase_config);
const app = initializeApp(firebaseConfig);
const auth = getAuth(app);
const db = getFirestore(app);
const appId = typeof __app_id !== 'undefined' ? __app_id : 'anti-resistensi-pro';

const App = () => {
  const [activeTab, setActiveTab] = useState('olahraga');
  const [selectedDate, setSelectedDate] = useState(new Date().toISOString().split('T')[0]);
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [isClearing, setIsClearing] = useState(false);
  const [showToast, setShowToast] = useState(false);
  const [toastMessage, setToastMessage] = useState("");
  const [isLoaded, setIsLoaded] = useState(false);
  const [user, setUser] = useState(null);
  const [historyLogs, setHistoryLogs] = useState([]);
  const [showHistory, setShowHistory] = useState(false);
  const [logToDelete, setLogToDelete] = useState(null);
  
  const [habits, setHabits] = useState({
    jalanKaki: false,
    minumCukaApel: false,
    tidurCukup: false,
    puasa16Jam: false,
    noSugar: false,
    jogging: false,
    latihanBeban: false,
    berenang: false,
    bersepeda: false,
    yoga: false,
    hiit: false
  });

  // AI Scanner State
  const [foodInput, setFoodInput] = useState('');
  const [analyzing, setAnalyzing] = useState(false);
  const [scanResult, setScanResult] = useState(null);
  const [previewImage, setPreviewImage] = useState(null);
  const fileInputRef = useRef(null);

  // 1. Authentikasi Awal
  useEffect(() => {
    const initAuth = async () => {
      if (typeof __initial_auth_token !== 'undefined' && __initial_auth_token) {
        await signInWithCustomToken(auth, __initial_auth_token);
      } else {
        await signInAnonymously(auth);
      }
    };
    initAuth();
    const unsubscribe = onAuthStateChanged(auth, (u) => {
      setUser(u);
      setIsLoaded(true);
    });
    return () => unsubscribe();
  }, []);

  // 2. Fetch Data Riwayat
  useEffect(() => {
    if (!user) return;

    const historyRef = collection(db, 'artifacts', appId, 'users', user.uid, 'history');
    
    const unsubscribe = onSnapshot(historyRef, (snapshot) => {
      const logs = snapshot.docs.map(doc => ({
        id: doc.id,
        ...doc.data()
      }));
      logs.sort((a, b) => new Date(b.tanggal) - new Date(a.tanggal));
      setHistoryLogs(logs);
    }, (error) => {
      console.error("Gagal mengambil riwayat:", error);
    });

    return () => unsubscribe();
  }, [user]);

  const toggleHabit = (key) => {
    setHabits(prev => ({ ...prev, [key]: !prev[key] }));
  };

  // 3. Simpan Data ke Database
  const handleSaveToSpreadsheet = async () => {
    if (!user) return;
    setIsSubmitting(true);
    
    try {
      const activeHabits = Object.keys(habits).filter(k => habits[k]);
      const sessionDoc = doc(db, 'artifacts', appId, 'users', user.uid, 'history', selectedDate);
      
      await setDoc(sessionDoc, {
        tanggal: selectedDate,
        aktivitas: activeHabits,
        timestamp: new Date().toISOString(),
        userId: user.uid
      });

      setToastMessage("Data Berhasil Disimpan!");
      setShowToast(true);
      setTimeout(() => setShowToast(false), 3000);
    } catch (error) {
      console.error("Error saving data:", error);
    } finally {
      setIsSubmitting(false);
    }
  };

  // 4. Hapus Log Tunggal
  const handleDeleteSingleLog = async (logId) => {
    if (!user) return;
    setIsClearing(true);
    
    try {
      await deleteDoc(doc(db, 'artifacts', appId, 'users', user.uid, 'history', logId));
      setLogToDelete(null);
      setToastMessage("Log Berhasil Dihapus!");
      setShowToast(true);
      setTimeout(() => setShowToast(false), 3000);
    } catch (error) {
      console.error("Gagal menghapus log:", error);
    } finally {
      setIsClearing(false);
    }
  };

  // Gemini AI Logic
  const analyzeFood = async (imageBody = null) => {
    setAnalyzing(true);
    setScanResult(null);
    const apiKey = ""; 

    const systemPrompt = `Anda adalah ahli gizi spesialis resistensi insulin dan diabetes. 
    Tugas Anda adalah menganalisis makanan/minuman yang diberikan dan menentukan apakah aman dikonsumsi.
    
    Format jawaban harus dalam bahasa Indonesia yang terstruktur:
    1. Status: [AMAN] / [BOLEH SESEKALI] / [HINDARI]
    2. Alasan Singkat: (Kaitkan dengan gula, serat, atau indeks glikemik)
    3. Tips: (Contoh: "Makanlah sayuran hijau terlebih dahulu")
    4. Alternatif: (Jika statusnya HINDARI)`;

    const userQuery = imageBody 
      ? "Identifikasi makanan dalam gambar ini dan berikan analisis kesehatannya."
      : `Apakah makanan/minuman "${foodInput}" aman untuk penderita resistensi insulin?`;

    const payload = {
      contents: [{
        parts: [
          { text: userQuery },
          ...(imageBody ? [{ inlineData: imageBody }] : [])
        ]
      }],
      systemInstruction: { parts: [{ text: systemPrompt }] }
    };

    let retries = 0;
    const maxRetries = 5;
    
    const callApi = async () => {
      try {
        const response = await fetch(`https://generativelanguage.googleapis.com/v1beta/models/gemini-2.5-flash-preview-09-2025:generateContent?key=${apiKey}`, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify(payload)
        });
        
        if (!response.ok) throw new Error('API Error');
        const data = await response.json();
        const text = data.candidates?.[0]?.content?.parts?.[0]?.text;
        setScanResult(text);
      } catch (error) {
        if (retries < maxRetries) {
          retries++;
          const delay = Math.pow(2, retries) * 1000;
          setTimeout(callApi, delay);
        } else {
          setScanResult("Gagal menghubungkan ke AI. Coba lagi nanti.");
        }
      } finally {
        setAnalyzing(false);
      }
    };

    callApi();
  };

  const handleImageUpload = (e) => {
    const file = e.target.files[0];
    if (file) {
      const reader = new FileReader();
      reader.onloadend = () => {
        const base64Data = reader.result.split(',')[1];
        setPreviewImage(reader.result);
        analyzeFood({ mimeType: file.type, data: base64Data });
      };
      reader.readAsDataURL(file);
    }
  };

  const schedule = [
    { hari: 'Senin', fokus: 'Bawah (Otot Besar)', detail: 'Squat (3x15), Lunges (3x10/kaki), Glute Bridge (3x20)', durasi: '30-45m', color: 'from-emerald-500 to-teal-600', instruksi: 'Fokus pada paha & bokong untuk membakar gula maksimal.' },
    { hari: 'Selasa', fokus: 'Atas & Perut', detail: 'Push-up (3x10), Plank (3x45 detik), Mountain Climbers (3x30)', durasi: '30-40m', color: 'from-blue-500 to-indigo-600', instruksi: 'Perkuat core untuk mengecilkan lingkar perut.' },
    { hari: 'Rabu', fokus: 'Istirahat Aktif', detail: 'Jalan santai (5000 langkah) atau Stretching Ringan (15m)', durasi: '30m', color: 'from-amber-400 to-orange-500', instruksi: 'Pemulihan aktif untuk menurunkan hormon stres.' },
    { hari: 'Kamis', fokus: 'Punggung & Postur', detail: 'Superman (3x15), Reverse Snow Angels (3x12), Doorway Rows (3x12)', durasi: '30-45m', color: 'from-purple-500 to-fuchsia-600', instruksi: 'Perbaiki postur leher berlemak (tech neck).' },
    { hari: 'Jumat', fokus: 'Kardio/HIIT', detail: 'Jogging (20-30m) atau Jumping Jacks (4 set x 1 menit)', durasi: '25-30m', color: 'from-rose-500 to-pink-600', instruksi: 'Meningkatkan detak jantung untuk lemak visceral.' },
    { hari: 'Sabtu', fokus: 'Kombinasi Bebas', detail: 'Pilih 4 gerakan favorit, lakukan berurutan (Sirkuit 3 putaran)', durasi: '40m', color: 'from-violet-500 to-indigo-600', instruksi: 'Gabungkan Squat, Push-up, dan Superman tanpa jeda lama.' },
    { hari: 'Minggu', fokus: 'Istirahat Total', detail: 'Tidur minimal 8 jam & Persiapan makan sehat (Meal Prep)', durasi: '-', color: 'from-slate-400 to-slate-500', instruksi: 'Otot tumbuh saat Anda istirahat, bukan saat berlatih.' },
  ];

  const nutritionGuides = [
    { title: 'PROTEIN (Pembangun Otot)', items: 'Telur, Dada Ayam, Ikan, Tempe, Tahu, Daging Sapi tanpa lemak, Yogurt.', icon: <Zap size={14} className="text-amber-500" />, bg: 'bg-amber-50' },
    { title: 'SERAT (Kontrol Gula Darah)', items: 'Bayam, Brokoli, Buncis, Kangkung, Asparagus, Terong, Mentimun, Selada.', icon: <Wind size={14} className="text-emerald-500" />, bg: 'bg-emerald-50' },
    { title: 'LEMAK SEHAT (Energi Stabil)', items: 'Alpukat, Almond, Minyak Zaitun (EVOO), Kenari, Chia, Flaxseed.', icon: <Sparkles size={14} className="text-blue-500" />, bg: 'bg-blue-50' },
    { title: 'KARBOHIDRAT KOMPLEKS', items: 'Nasi Merah, Ubi Jalar, Jagung Rebus, Oat, Quinoa, Kacang Merah.', icon: <Flame size={14} className="text-indigo-500" />, bg: 'bg-indigo-50' },
  ];

  const foodsToAvoid = [
    { category: 'Minuman Manis', items: 'Soda, boba, jus buah kemasan, kopi sachet dengan krimer/gula, sirup, susu kental manis.' },
    { category: 'Karbohidrat Olahan', items: 'Mie instan, roti putih, pasta putih, nasi putih porsi besar, bakwan, donat, kue-kue manis.' },
    { category: 'Lemak Trans & Jenuh', items: 'Gorengan, margarin, makanan cepat saji (fast food), camilan kemasan yang berminyak.' },
    { category: 'Lain-lain', items: 'Sereal sarapan tinggi gula, yogurt berperasa buah manis, buah-buahan kaleng dalam sirup.' }
  ];

  return (
    <div className={`min-h-screen bg-slate-50 text-slate-900 font-sans pb-12 transition-opacity duration-700 ${isLoaded ? 'opacity-100' : 'opacity-0'}`}>
      
      {/* Toast */}
      <div className={`fixed top-6 left-1/2 -translate-x-1/2 z-[300] transition-all duration-500 transform ${showToast ? 'translate-y-0 opacity-100' : '-translate-y-12 opacity-0'}`}>
        <div className="bg-slate-900/90 backdrop-blur-md text-white px-6 py-3 rounded-2xl shadow-2xl flex items-center gap-3 border border-white/10">
          <CheckCircle2 size={18} className="text-emerald-400" />
          <span className="text-sm font-medium">{toastMessage}</span>
        </div>
      </div>

      {/* Modal Riwayat Log */}
      {showHistory && (
        <div className="fixed inset-0 z-[150] bg-slate-900/60 backdrop-blur-sm flex items-end sm:items-center justify-center p-4 animate-in fade-in duration-300">
          <div className="bg-white w-full max-w-md rounded-[2.5rem] shadow-2xl overflow-hidden animate-in slide-in-from-bottom-10 duration-500 flex flex-col max-h-[85vh] relative">
            <div className="p-6 border-b border-slate-50 flex items-center justify-between bg-slate-50/50">
              <div className="flex items-center gap-3 text-slate-800">
                <History className="text-emerald-600" size={24} />
                <h2 className="text-xl font-bold tracking-tight">Riwayat Log</h2>
              </div>
              <button onClick={() => setShowHistory(false)} className="p-2 bg-slate-200/50 hover:bg-slate-200 rounded-full transition-colors">
                <X size={20} />
              </button>
            </div>
            
            <div className="p-6 overflow-y-auto flex-1 space-y-4">
              {historyLogs.length === 0 ? (
                <div className="text-center py-12 space-y-4">
                  <div className="w-16 h-16 bg-slate-100 rounded-full flex items-center justify-center mx-auto text-slate-300">
                    <Calendar size={32} />
                  </div>
                  <p className="text-sm font-medium text-slate-400">Belum ada riwayat tersimpan.</p>
                </div>
              ) : (
                historyLogs.map((log) => (
                  <div key={log.id} className="p-4 rounded-3xl border border-slate-100 bg-slate-50/50 hover:border-emerald-200 transition-all group relative">
                    <div className="flex justify-between items-start mb-3">
                      <div>
                        <span className="text-xs font-black text-emerald-600 uppercase tracking-widest">{log.tanggal}</span>
                        <div className="mt-1 flex items-center gap-1.5">
                          <div className="px-2 py-0.5 bg-emerald-100 rounded-md text-[9px] font-bold text-emerald-700">Tersimpan</div>
                        </div>
                      </div>
                      
                      <button 
                        onClick={() => setLogToDelete(log.id)}
                        className="p-2 text-slate-300 hover:text-rose-500 hover:bg-rose-50 rounded-xl transition-all opacity-0 group-hover:opacity-100"
                      >
                        <Trash2 size={16} />
                      </button>
                    </div>
                    <div className="flex flex-wrap gap-1.5">
                      {log.aktivitas?.map((act, i) => (
                        <span key={i} className="text-[10px] font-bold bg-white px-2 py-1 rounded-lg text-slate-600 border border-slate-100 shadow-sm flex items-center gap-1">
                          <Check size={8} className="text-emerald-500" /> {act}
                        </span>
                      ))}
                    </div>

                    {logToDelete === log.id && (
                      <div className="absolute inset-0 bg-white/95 backdrop-blur-sm z-10 rounded-3xl flex items-center justify-between px-6 animate-in fade-in slide-in-from-right-4 duration-200">
                         <div className="text-left">
                            <p className="text-[11px] font-black text-slate-900 uppercase">Hapus entri ini?</p>
                            <p className="text-[10px] text-slate-400 font-medium">Data akan hilang permanen</p>
                         </div>
                         <div className="flex gap-2">
                            <button 
                              onClick={() => setLogToDelete(null)}
                              className="px-3 py-1.5 text-[10px] font-bold text-slate-500 hover:bg-slate-100 rounded-lg transition-colors"
                            >
                              Batal
                            </button>
                            <button 
                              onClick={() => handleDeleteSingleLog(log.id)}
                              disabled={isClearing}
                              className="px-4 py-1.5 text-[10px] font-bold bg-rose-500 text-white rounded-lg shadow-sm hover:bg-rose-600 transition-colors flex items-center gap-2"
                            >
                              {isClearing ? <Loader2 size={10} className="animate-spin" /> : <Trash2 size={10} />}
                              Hapus
                            </button>
                         </div>
                      </div>
                    )}
                  </div>
                ))
              )}
            </div>

            <div className="p-6 bg-slate-50/50 text-center">
              <p className="text-[10px] font-black text-slate-400 uppercase tracking-widest">Pilih ikon sampah pada kartu untuk menghapus log tertentu</p>
            </div>
          </div>
        </div>
      )}

      {/* Hero Header */}
      <header className="relative bg-emerald-600 text-white pt-10 pb-20 px-6 overflow-hidden">
        <div className="absolute top-[-20%] right-[-10%] w-64 h-64 bg-emerald-400/20 rounded-full blur-3xl animate-pulse"></div>
        <div className="max-w-md mx-auto relative z-10">
          <div className="flex justify-between items-start">
            <div>
              <h1 className="text-3xl font-extrabold tracking-tight">Insulin Care</h1>
              <p className="text-emerald-100 text-sm mt-1 font-medium opacity-80 italic">Program Metabolisme Presisi</p>
            </div>
            <div className="bg-white/20 backdrop-blur-md p-2 rounded-xl border border-white/10">
              <Sparkles className="text-emerald-100" size={20} />
            </div>
          </div>

          <div className="mt-8 flex bg-black/10 backdrop-blur-lg p-1.5 rounded-2xl border border-white/10 shadow-inner">
            {[
              { id: 'olahraga', icon: <Dumbbell size={16}/>, label: 'Latihan' },
              { id: 'nutrisi', icon: <Utensils size={16}/>, label: 'Nutrisi' },
              { id: 'ai-scanner', icon: <Camera size={16}/>, label: 'AI Scan' },
              { id: 'habits', icon: <CheckCircle2 size={16}/>, label: 'Habit' }
            ].map((tab) => (
              <button 
                key={tab.id}
                onClick={() => setActiveTab(tab.id)}
                className={`flex-1 flex flex-col items-center gap-1 py-2.5 rounded-xl text-[10px] font-bold uppercase tracking-wider transition-all duration-300 ${activeTab === tab.id ? 'bg-white text-emerald-700 shadow-lg scale-105' : 'text-emerald-100 hover:bg-white/5'}`}
              >
                {tab.icon}
                {tab.label}
              </button>
            ))}
          </div>
        </div>
      </header>

      <main className="max-w-md mx-auto px-5 -mt-10 relative z-20">
        
        {/* TAB WORKOUT */}
        {activeTab === 'olahraga' && (
          <div className="space-y-4 animate-in fade-in slide-in-from-bottom-6 duration-500">
            {schedule.map((day, idx) => (
              <div key={idx} className="group bg-white rounded-3xl p-5 shadow-sm border border-slate-100 hover:shadow-xl transition-all duration-300">
                <div className="flex justify-between items-start mb-3">
                  <div className={`px-3 py-1 rounded-full text-[10px] font-black text-white bg-gradient-to-r ${day.color} uppercase tracking-tighter`}>{day.hari}</div>
                  <div className="flex items-center gap-1 text-slate-400 text-[10px] font-bold"><Clock size={12} /> {day.durasi}</div>
                </div>
                <h3 className="font-bold text-slate-800 text-lg group-hover:text-emerald-600 transition-colors">{day.fokus}</h3>
                <p className="text-sm text-slate-500 mt-1 mb-4 leading-relaxed font-medium">{day.detail}</p>
                <div className="flex items-center gap-3 p-3 bg-slate-50 rounded-2xl border border-slate-100">
                  <Info size={14} className="text-emerald-600 shrink-0" />
                  <p className="text-[11px] text-slate-600 font-medium italic">{day.instruksi}</p>
                </div>
              </div>
            ))}
          </div>
        )}

        {/* TAB NUTRISI */}
        {activeTab === 'nutrisi' && (
          <div className="space-y-6 animate-in fade-in slide-in-from-bottom-6 duration-500 pb-8">
            <div className="bg-white p-6 rounded-[2.5rem] shadow-sm border border-slate-100 text-center">
              <h2 className="font-black text-slate-800 mb-6 uppercase tracking-widest text-[10px] flex items-center justify-center gap-2">
                <Utensils size={14} className="text-emerald-500"/> STRATEGI PIRING SEHAT
              </h2>
              <div className="relative w-48 h-48 mx-auto mb-6 transition-transform duration-700 hover:scale-105">
                 <svg viewBox="0 0 100 100" className="drop-shadow-xl">
                    <circle cx="50" cy="50" r="45" fill="#f8fafc" />
                    <path d="M 50 50 L 50 5 Z A 45 45 0 0 1 95 50 Z" fill="#fef3c7" stroke="#fff" strokeWidth="1.5" /> 
                    <path d="M 50 50 L 95 50 A 45 45 0 0 1 50 95 Z" fill="#dbeafe" stroke="#fff" strokeWidth="1.5" />
                    <path d="M 50 50 L 50 95 A 45 45 0 0 1 5 50 A 45 45 0 0 1 50 5 Z" fill="#d1fae5" stroke="#fff" strokeWidth="1.5" />
                 </svg>
                 <div className="absolute inset-0 flex flex-col items-center justify-center pointer-events-none">
                    <span className="text-[9px] font-black text-emerald-800 absolute left-4">50% SERAT</span>
                    <span className="text-[9px] font-black text-amber-800 absolute top-9 right-5 leading-tight text-center">25%<br/>PROTEIN</span>
                    <span className="text-[9px] font-black text-blue-800 absolute bottom-9 right-5 leading-tight text-center">25%<br/>KARBO</span>
                 </div>
              </div>
              <div className="inline-flex items-center gap-2 bg-emerald-600 px-6 py-2.5 rounded-full text-white font-black text-[10px] uppercase tracking-widest shadow-lg shadow-emerald-200">
                Sayuran <ArrowRight size={12} strokeWidth={3}/> Protein <ArrowRight size={12} strokeWidth={3}/> Karbo
              </div>
            </div>

            {/* Rekomendasi Pilihan Makanan */}
            <div className="space-y-3">
              <h3 className="text-[10px] font-black text-slate-300 uppercase tracking-widest px-1">Pilihan Terbaik</h3>
              <div className="grid grid-cols-1 gap-3">
                {nutritionGuides.map((guide, i) => (
                  <div key={i} className={`${guide.bg} p-5 rounded-3xl border border-white shadow-sm flex items-center gap-4 group transition-all`}>
                    <div className="bg-white p-3 rounded-2xl shadow-sm">{guide.icon}</div>
                    <div>
                      <h3 className="text-[10px] font-black uppercase tracking-widest text-slate-700">{guide.title}</h3>
                      <p className="text-xs text-slate-500 font-medium leading-relaxed">{guide.items}</p>
                    </div>
                  </div>
                ))}
              </div>
            </div>

            {/* Bagian HINDARI (Baru ditambahkan) */}
            <div className="bg-rose-50 p-6 rounded-[2.5rem] border border-rose-100">
              <h3 className="text-rose-700 font-black text-[10px] uppercase tracking-widest mb-4 flex items-center gap-2">
                <Ban size={14} /> MUSUH INSULIN (HINDARI)
              </h3>
              <div className="space-y-4">
                {foodsToAvoid.map((item, idx) => (
                  <div key={idx} className="bg-white/60 p-3 rounded-2xl border border-white">
                    <span className="text-[10px] font-black text-rose-800 uppercase block mb-1">{item.category}</span>
                    <p className="text-xs text-rose-600 font-medium leading-relaxed">{item.items}</p>
                  </div>
                ))}
              </div>
              <div className="mt-6 p-4 bg-rose-600 text-white rounded-2xl text-center shadow-lg shadow-rose-200">
                <p className="text-[10px] font-bold italic">"Gula cair & Tepung olahan adalah pemicu utama perut buncit."</p>
              </div>
            </div>
          </div>
        )}

        {/* TAB AI SCAN */}
        {activeTab === 'ai-scanner' && (
          <div className="space-y-4 animate-in fade-in slide-in-from-bottom-6 duration-500">
            <div className="bg-white p-6 rounded-[2.5rem] shadow-sm border border-slate-100">
              <div className="flex items-center justify-between mb-6">
                 <h2 className="font-bold text-slate-800">Laboratorium AI</h2>
                 <div className="px-3 py-1 bg-emerald-100 rounded-full text-[10px] font-black text-emerald-700 uppercase">Beta 2.5</div>
              </div>
              
              <div className="space-y-4">
                <div className="relative group">
                  <input 
                    type="text" 
                    placeholder="Apa yang Anda makan?"
                    value={foodInput}
                    onChange={(e) => setFoodInput(e.target.value)}
                    className="w-full pl-12 pr-4 py-4 bg-slate-50 border-2 border-transparent focus:border-emerald-500 focus:bg-white rounded-2xl outline-none text-sm transition-all duration-300 shadow-inner"
                    onKeyDown={(e) => e.key === 'Enter' && analyzeFood()}
                  />
                  <Search size={20} className="absolute left-4 top-4 text-slate-300" />
                  <button onClick={() => analyzeFood()} disabled={analyzing || !foodInput.trim()} className="absolute right-2 top-2 bg-slate-900 text-white px-5 py-2 rounded-xl text-xs font-bold disabled:bg-slate-200 shadow-md">Cek</button>
                </div>

                <div className="flex items-center gap-4 py-2">
                  <div className="h-px bg-slate-100 flex-1"></div>
                  <span className="text-[10px] text-slate-400 font-black uppercase tracking-widest">Kamera</span>
                  <div className="h-px bg-slate-100 flex-1"></div>
                </div>

                <button onClick={() => fileInputRef.current.click()} disabled={analyzing} className="w-full flex items-center justify-center gap-3 py-4 border-2 border-dashed border-slate-200 rounded-[2rem] text-slate-400 hover:border-emerald-500 hover:text-emerald-600 transition-all">
                  <Camera size={20} />
                  <span className="text-sm font-bold uppercase tracking-wider">Ambil Foto Makanan</span>
                </button>
                <input type="file" ref={fileInputRef} hidden accept="image/*" onChange={handleImageUpload} />
              </div>

              {(analyzing || scanResult) && (
                <div className="mt-8 space-y-4">
                  {analyzing ? (
                    <div className="bg-slate-50 rounded-3xl p-10 flex flex-col items-center justify-center gap-4 border border-slate-100">
                      <Loader2 size={40} className="text-emerald-500 animate-spin" />
                      <p className="text-[10px] font-black text-slate-400 uppercase tracking-widest">Menganalisis...</p>
                    </div>
                  ) : (
                    <div className="space-y-4">
                      {previewImage && <img src={previewImage} alt="Food" className="w-full h-48 rounded-3xl object-cover border-4 border-white shadow-xl" />}
                      <div className="bg-slate-900 text-slate-100 p-6 rounded-[2rem] shadow-2xl relative overflow-hidden">
                         <div className="absolute top-0 right-0 p-4 opacity-10"><Zap size={60} /></div>
                         <div className="relative z-10">
                            <pre className="text-sm font-medium whitespace-pre-wrap font-sans leading-relaxed opacity-90">{scanResult}</pre>
                         </div>
                      </div>
                      <button onClick={() => {setScanResult(null); setPreviewImage(null); setFoodInput('');}} className="w-full py-2 text-[10px] font-black text-slate-400 uppercase tracking-widest">Reset</button>
                    </div>
                  )}
                </div>
              )}
            </div>
          </div>
        )}

        {/* TAB HABITS */}
        {activeTab === 'habits' && (
          <div className="space-y-4 animate-in fade-in slide-in-from-bottom-6 duration-500">
            <div className="bg-white p-6 rounded-[2.5rem] shadow-sm border border-slate-100">
              <div className="flex justify-between items-center mb-8">
                <div>
                  <h2 className="font-bold text-slate-800 text-xl tracking-tight">Progres Harian</h2>
                  <p className="text-xs text-slate-400 font-medium">Lacak perjalanan metabolisme Anda.</p>
                </div>
                <div className="relative group">
                  <div className="absolute -inset-1 bg-gradient-to-r from-emerald-500 to-teal-500 rounded-2xl blur opacity-0 group-focus-within:opacity-20 transition duration-300"></div>
                  <div className="relative flex items-center bg-white border border-slate-100 rounded-xl px-3 py-2 transition-all">
                    <Calendar size={14} className="text-emerald-500 mr-2" />
                    <input type="date" value={selectedDate} onChange={(e) => setSelectedDate(e.target.value)} className="bg-transparent border-none outline-none text-xs font-black text-slate-700 cursor-pointer" />
                  </div>
                </div>
              </div>
              
              <div className="space-y-8">
                <div>
                  <h3 className="text-[10px] font-black text-slate-300 uppercase tracking-[0.2em] mb-4 flex items-center gap-2 px-1">
                    <div className="h-px bg-slate-100 flex-1"></div> Habit Inti <div className="h-px bg-slate-100 flex-1"></div>
                  </h3>
                  <div className="grid grid-cols-1 gap-3">
                    <HabitItem label="15m Jalan kaki pasca makan" checked={habits.jalanKaki} onToggle={() => toggleHabit('jalanKaki')} />
                    <HabitItem label="7-8 Jam Tidur Berkualitas" checked={habits.tidurCukup} onToggle={() => toggleHabit('tidurCukup')} />
                    <HabitItem label="Cuka Apel + Air (Pre-meal)" checked={habits.minumCukaApel} onToggle={() => toggleHabit('minumCukaApel')} />
                    <HabitItem label="Berhenti Makan Jam 8 Malam" checked={habits.puasa16Jam} onToggle={() => toggleHabit('puasa16Jam')} />
                    <HabitItem label="Tanpa Gula Cair / Soda" checked={habits.noSugar} onToggle={() => toggleHabit('noSugar')} />
                  </div>
                </div>

                <div>
                  <h3 className="text-[10px] font-black text-slate-300 uppercase tracking-[0.2em] mb-4 flex items-center gap-2 px-1">
                    <div className="h-px bg-slate-100 flex-1"></div> Latihan Pilihan <div className="h-px bg-slate-100 flex-1"></div>
                  </h3>
                  <div className="grid grid-cols-1 gap-3">
                    <HabitItem label="Latihan Beban" checked={habits.latihanBeban} onToggle={() => toggleHabit('latihanBeban')} icon={<Dumbbell size={18} />} />
                    <HabitItem label="Jogging (20-30m)" checked={habits.jogging} onToggle={() => toggleHabit('jogging')} icon={<Flame size={18} />} />
                    <HabitItem label="Berenang" checked={habits.berenang} onToggle={() => toggleHabit('berenang')} icon={<Waves size={18} />} />
                    <HabitItem label="Bersepeda" checked={habits.bersepeda} onToggle={() => toggleHabit('bersepeda')} icon={<Bike size={18} />} />
                    <HabitItem label="Yoga / Stretching" checked={habits.yoga} onToggle={() => toggleHabit('yoga')} icon={<Wind size={18} />} />
                    <HabitItem label="HIIT / Loncat Tali" checked={habits.hiit} onToggle={() => toggleHabit('hiit')} icon={<Zap size={18} />} />
                  </div>
                </div>

                <div className="pt-6 border-t border-slate-50">
                   <button 
                    onClick={handleSaveToSpreadsheet}
                    disabled={isSubmitting || !user}
                    className="w-full flex items-center justify-center gap-3 py-5 bg-slate-900 hover:bg-black text-white rounded-3xl font-black text-xs uppercase tracking-widest shadow-xl transition-all active:scale-95 disabled:bg-slate-200 shadow-slate-200 shadow-lg"
                  >
                    {isSubmitting ? (
                      <>
                        <Loader2 size={16} className="animate-spin" />
                        <span>Menyimpan...</span>
                      </>
                    ) : (
                      <>
                        <Save size={16} />
                        <span>Simpan Data Sesi</span>
                      </>
                    )}
                  </button>
                  <button 
                    onClick={() => setShowHistory(true)}
                    className="w-full flex items-center justify-center gap-2 text-[10px] font-black text-slate-300 uppercase tracking-widest hover:text-emerald-500 transition-colors py-4"
                  >
                    <History size={12} />
                    Lihat Riwayat Log
                  </button>
                </div>
              </div>
            </div>
          </div>
        )}
      </main>
    </div>
  );
};

const HabitItem = ({ label, checked, onToggle, icon }) => (
  <button onClick={onToggle} className={`w-full group flex items-center justify-between p-4 rounded-2xl border transition-all duration-300 active:scale-95 ${checked ? 'bg-emerald-50 border-emerald-100 shadow-inner' : 'bg-white border-slate-100 hover:border-emerald-200 shadow-sm'}`}>
    <div className="flex items-center gap-3 pr-4 text-left">
      <div className={`w-10 h-10 rounded-xl flex items-center justify-center transition-colors ${checked ? 'bg-emerald-500 text-white' : 'bg-slate-50 text-slate-400'}`}>
        {checked ? <Check size={20} strokeWidth={4} /> : (icon || <Zap size={18} />)}
      </div>
      <span className={`text-sm font-bold tracking-tight ${checked ? 'text-emerald-800' : 'text-slate-600'}`}>{label}</span>
    </div>
    <div className={`w-2 h-2 rounded-full transition-all duration-500 ${checked ? 'bg-emerald-500 scale-150 shadow-[0_0_10px_rgba(16,185,129,0.5)]' : 'bg-slate-200'}`}></div>
  </button>
);

export default App;