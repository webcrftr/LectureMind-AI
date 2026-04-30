/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import { useState, useEffect, useRef, ChangeEvent, ReactNode } from 'react';
import { 
  LayoutDashboard, 
  Video, 
  CreditCard, 
  Gamepad2, 
  FileText, 
  BarChart3, 
  Youtube, 
  Search, 
  Plus, 
  Trash2, 
  Download, 
  ChevronRight, 
  Clock, 
  BookOpen, 
  CheckCircle2,
  AlertCircle,
  X,
  History,
  RotateCcw,
  Zap
} from 'lucide-react';
import { motion, AnimatePresence } from 'motion/react';
import { GoogleGenAI } from "@google/genai";

// --- Types ---

type Subject = 'Physics' | 'Chemistry' | 'Maths' | 'Biology' | 'General';

interface StudyMaterial {
  id: string;
  videoId: string;
  videoTitle: string;
  subject: Subject;
  difficulty: string;
  summary: string;
  keyConcepts: string[];
  formulas: { name: string; formula: string; description: string }[];
  flashcards: { question: string; answer: string }[];
  quiz: { question: string; options: string[]; correctIndex: number; explanation: string }[];
  quickRevision: string[];
  createdAt: number;
}

interface UserProgress {
  lecturesCount: number;
  quizzesTaken: number;
  averageScore: number;
  subjectsDistribution: Record<Subject, number>;
  studyHours: number;
}

// --- Constants ---

const SUBJECT_COLORS: Record<Subject, string> = {
  Physics: 'text-blue-400 bg-blue-400/10 border-blue-400/20',
  Chemistry: 'text-green-400 bg-green-400/10 border-green-400/20',
  Biology: 'text-red-400 bg-red-400/10 border-red-400/20',
  Maths: 'text-orange-400 bg-orange-400/10 border-orange-400/20',
  General: 'text-purple-400 bg-purple-400/10 border-purple-400/20',
};

const GENAI_MODEL = 'gemini-3-flash-preview';

// --- Utils ---

const getYouTubeVideoId = (url: string) => {
  const regExp = /^.*(youtu.be\/|v\/|u\/\w\/|embed\/|watch\?v=|\&v=)([^#\&\?]*).*/;
  const match = url.match(regExp);
  return (match && match[2].length === 11) ? match[2] : null;
};

const detectSubjectFromURL = (url: string): Subject | null => {
  const lowerUrl = url.toLowerCase();
  if (lowerUrl.includes('physics')) return 'Physics';
  if (lowerUrl.includes('chemistry') || lowerUrl.includes('organic') || lowerUrl.includes('inorganic')) return 'Chemistry';
  if (lowerUrl.includes('biology') || lowerUrl.includes('neet') || lowerUrl.includes('bio')) return 'Biology';
  if (lowerUrl.includes('maths') || lowerUrl.includes('math') || lowerUrl.includes('trigonometry') || lowerUrl.includes('calculus')) return 'Maths';
  return null;
};

// --- Main App Component ---

export default function App() {
  const [activeTab, setActiveTab] = useState<'dashboard' | 'lectures' | 'flashcards' | 'quiz' | 'notes' | 'progress'>('dashboard');
  const [isMounted, setIsMounted] = useState(false);
  const [url, setUrl] = useState('');
  const [detectedSubject, setDetectedSubject] = useState<Subject | ''>('');
  const [isGenerating, setIsGenerating] = useState(false);
  const [currentMaterial, setCurrentMaterial] = useState<StudyMaterial | null>(null);
  const [savedMaterials, setSavedMaterials] = useState<StudyMaterial[]>([]);
  const [stats, setStats] = useState({ quizzesTaken: 0, points: 0 });
  const [studyTab, setStudyTab] = useState<'summary' | 'formulas' | 'flashcards' | 'quiz' | 'revision'>('summary');
  const [error, setError] = useState<string | null>(null);

  // Load from localStorage
  useEffect(() => {
    setIsMounted(true);
    const data = localStorage.getItem('lecture_mind_data');
    if (data) {
      setSavedMaterials(JSON.parse(data));
    }
    const savedStats = localStorage.getItem('lecture_mind_stats');
    if (savedStats) {
      setStats(JSON.parse(savedStats));
    }
  }, []);

  // Save to localStorage
  useEffect(() => {
    localStorage.setItem('lecture_mind_data', JSON.stringify(savedMaterials));
  }, [savedMaterials]);

  useEffect(() => {
    localStorage.setItem('lecture_mind_stats', JSON.stringify(stats));
  }, [stats]);

  const onQuizComplete = (score: number) => {
    setStats(prev => ({
      quizzesTaken: prev.quizzesTaken + 1,
      points: prev.points + (score * 10)
    }));
  };

  const handleUrlInput = (e: ChangeEvent<HTMLInputElement>) => {
    const input = e.target.value;
    setUrl(input);
    const subject = detectSubjectFromURL(input);
    if (subject) setDetectedSubject(subject);
  };

  const handleSummarize = async () => {
    const videoId = getYouTubeVideoId(url);
    if (!videoId) {
      setError('Invalid YouTube URL');
      return;
    }
    if (!detectedSubject) {
      setError('Please select a subject');
      return;
    }

    setIsGenerating(true);
    setError(null);
    setCurrentMaterial(null);

    try {
      const ai = new GoogleGenAI({ apiKey: process.env.GEMINI_API_KEY });
      const prompt = `You are a JEE/NEET expert tutor specializing in ${detectedSubject}. The user has provided a YouTube video about ${detectedSubject}. Generate complete ${detectedSubject} study material based on the topic of this video ID: ${videoId}. 

STRICT RULE: Every single part of your response — summary, key concepts, formulas, flashcards, quiz questions — must be 100% about ${detectedSubject} only. Do NOT include content from any other subject.

Return ONLY a valid JSON object with these exact keys:
- subject: must be exactly '${detectedSubject}'
- difficulty: Easy or Medium or Hard
- videoTitle: a suitable academic title for this ${detectedSubject} lecture
- summary: 3 detailed paragraphs as a single string, fully about ${detectedSubject} topic from the video
- keyConcepts: array of 10 strings, all about ${detectedSubject}
- formulas: array of objects with name/formula/description — all ${detectedSubject} formulas (if Biology, use definitions instead)
- flashcards: array of 10 objects with question/answer — all based on ${detectedSubject} content
- quiz: array of 5 objects with question/options (array of 4)/correctIndex (0-3)/explanation — all ${detectedSubject} MCQs
- quickRevision: array of 15 strings — all ${detectedSubject} revision points

No markdown, no extra text, pure JSON only.`;

      const response = await ai.models.generateContent({
        model: GENAI_MODEL,
        contents: prompt,
        config: {
          responseMimeType: 'application/json'
        }
      });

      const data = JSON.parse(response.text);
      const newMaterial: StudyMaterial = {
        ...data,
        id: Date.now().toString(),
        videoId,
        createdAt: Date.now()
      };
      
      setCurrentMaterial(newMaterial);
      setStudyTab('summary');
    } catch (err) {
      console.error(err);
      setError('Failed to generate content. Please try again.');
    } finally {
      setIsGenerating(false);
    }
  };

  const saveToLibrary = () => {
    if (currentMaterial && !savedMaterials.find(m => m.id === currentMaterial.id)) {
      setSavedMaterials([currentMaterial, ...savedMaterials]);
      setActiveTab('lectures');
    }
  };

  const deleteMaterial = (id: string) => {
    setSavedMaterials(savedMaterials.filter(m => m.id !== id));
  };

  const downloadPDF = () => {
    if (!currentMaterial) return;
    const { jspdf } = window as any;
    const doc = new jspdf.jsPDF();
    
    doc.setFontSize(20);
    doc.text(`LectureMind AI - ${currentMaterial.videoTitle}`, 20, 20);
    doc.setFontSize(12);
    doc.text(`Subject: ${currentMaterial.subject} | Difficulty: ${currentMaterial.difficulty}`, 20, 30);
    
    doc.setFontSize(14);
    doc.text('Summary', 20, 45);
    doc.setFontSize(10);
    const splitSummary = doc.splitTextToSize(currentMaterial.summary, 170);
    doc.text(splitSummary, 20, 55);

    doc.addPage();
    doc.setFontSize(14);
    doc.text('Key Concepts', 20, 20);
    currentMaterial.keyConcepts.forEach((concept, i) => {
      doc.text(`${i + 1}. ${concept}`, 20, 30 + (i * 10));
    });

    doc.save(`${currentMaterial.videoTitle.replace(/\s+/g, '_')}_Study_Material.pdf`);
  };

  // --- Views ---

  if (!isMounted) {
    return <div className="h-screen bg-[#0a0a1a]" />;
  }

  return (
    <div className="flex h-screen bg-[#0a0a1a] text-gray-100 font-sans overflow-hidden">
      {/* Sidebar */}
      <nav className="w-60 sidebar-border bg-slate-950/40 flex flex-col items-stretch pt-8 shadow-2xl">
        <div className="px-8 mb-10">
          <h1 className="text-xl font-black tracking-tighter text-white">
            LECTUREMIND<span className="text-accent-purple">AI</span>
          </h1>
        </div>

        <div className="flex-1 space-y-1">
          <SidebarLink icon={<LayoutDashboard size={18} />} label="Dashboard" active={activeTab === 'dashboard'} onClick={() => setActiveTab('dashboard')} />
          <SidebarLink icon={<Video size={18} />} label="My Lectures" active={activeTab === 'lectures'} onClick={() => setActiveTab('lectures')} />
          <SidebarLink icon={<CreditCard size={18} />} label="Flashcards" active={activeTab === 'flashcards'} onClick={() => setActiveTab('flashcards')} />
          <SidebarLink icon={<Gamepad2 size={18} />} label="Quiz Mode" active={activeTab === 'quiz'} onClick={() => setActiveTab('quiz')} />
          <SidebarLink icon={<FileText size={18} />} label="My Notes" active={activeTab === 'notes'} onClick={() => setActiveTab('notes')} />
          <SidebarLink icon={<BarChart3 size={18} />} label="Progress" active={activeTab === 'progress'} onClick={() => setActiveTab('progress')} />
        </div>

        <div className="p-6 border-t border-white/10">
          <div className="text-[10px] text-slate-500 font-bold mb-1 tracking-widest uppercase">Student Version</div>
          <div className="text-xs font-semibold text-slate-300">V 2.1.0</div>
        </div>
      </nav>

      {/* Main Content */}
      <main className="flex-1 overflow-y-auto relative bg-[#0a0a1a]">
        {/* Header with Profile */}
        <header className="p-8 pb-4 flex justify-between items-center relative z-10">
          <div className="flex flex-col">
            <h2 className="text-[10px] text-slate-400 uppercase tracking-[0.2em] font-bold mb-1">Welcome Back</h2>
            <h1 className="text-2xl font-bold">Hello, Prince Rana</h1>
          </div>
          <div className="flex items-center gap-4 glass py-2.5 px-5 shadow-xl">
            <div className="text-right">
              <div className="text-sm font-bold">Prince Rana</div>
              <div className="text-[10px] text-accent-purple font-bold tracking-wider">JEE ASPIRANT 2025</div>
            </div>
            <div className="w-10 h-10 rounded-full accent-gradient flex items-center justify-center font-black text-xs text-white shadow-lg shadow-purple-500/20">
              JEE
            </div>
          </div>
        </header>

        <div className="max-w-6xl mx-auto p-8 pt-4">
          <AnimatePresence mode="wait">
            {activeTab === 'dashboard' && (
              <motion.div 
                key="dashboard"
                initial={{ opacity: 0, y: 12 }}
                animate={{ opacity: 1, y: 0 }}
                exit={{ opacity: 0, y: -12 }}
                transition={{ duration: 0.3 }}
                className="space-y-12"
              >
                {/* Hero Section */}
                <div className="space-y-6 pt-4">
                  <h2 className="text-[42px] hero-text font-extrabold tracking-tighter leading-[1.1]">
                    Turn Any Lecture Into <br />
                    Smart Study Material
                  </h2>

                  <div className="relative group max-w-4xl">
                    <div className="glass p-4 flex gap-4 shadow-2xl bg-white/[0.02]">
                      <div className="flex-1 relative flex items-center gap-3 bg-slate-900/50 border border-white/10 rounded-xl px-4 focus-within:border-accent-purple/50 transition-colors">
                        <Youtube className="text-red-500 flex-shrink-0" size={20} />
                        <input 
                          type="text" 
                          placeholder="Paste YouTube Video URL here..." 
                          className="w-full bg-transparent border-none outline-none py-3 text-sm text-white placeholder-slate-500 font-medium"
                          value={url}
                          onChange={handleUrlInput}
                        />
                      </div>
                      
                      <div className="flex items-center gap-3">
                        <select 
                          className="bg-slate-900/50 border border-white/10 rounded-xl px-4 py-3 text-xs text-white appearance-none cursor-pointer focus:outline-none focus:border-accent-purple/50 transition-colors min-w-[140px]"
                          value={detectedSubject}
                          onChange={(e) => setDetectedSubject(e.target.value as Subject)}
                        >
                          <option value="">Select Subject</option>
                          <option value="Physics">Physics</option>
                          <option value="Chemistry">Chemistry</option>
                          <option value="Maths">Maths</option>
                          <option value="Biology">Biology</option>
                        </select>
                        
                        <button 
                          onClick={handleSummarize}
                          disabled={isGenerating || !url}
                          className="accent-gradient px-8 py-3 rounded-xl font-bold text-sm tracking-wide hover:opacity-90 active:scale-[0.98] transition-all disabled:opacity-50 whitespace-nowrap shadow-lg shadow-purple-500/20 text-white"
                        >
                          {isGenerating ? 'ANALYZING...' : 'SUMMARIZE'}
                        </button>
                      </div>
                    </div>
                    {error && (
                      <p className="text-red-400 text-xs mt-3 flex items-center gap-2 px-2 font-medium">
                        <AlertCircle size={14} /> {error}
                      </p>
                    )}
                  </div>
                </div>

                {/* Features Section */}
                {!currentMaterial && !isGenerating && (
                  <div className="grid grid-cols-1 md:grid-cols-4 gap-4">
                    <FeatureCard 
                      icon={<BookOpen size={20} />} 
                      title="Smart Summary" 
                      desc="AI-powered structured notes from lectures."
                      gradient="from-blue-500/20 via-blue-500/5 to-transparent"
                      onClick={() => setError("Please summarize a video first to see the summary!")}
                    />
                    <FeatureCard 
                      icon={<CreditCard size={20} />} 
                      title="Flashcards" 
                      desc="Auto-generated cards for memory recall."
                      gradient="from-purple-500/20 via-purple-500/5 to-transparent"
                      onClick={() => setActiveTab('flashcards')}
                    />
                    <FeatureCard 
                      icon={<Gamepad2 size={20} />} 
                      title="Quiz Mode" 
                      desc="Test your knowledge with timed MCQs."
                      gradient="from-orange-500/20 via-orange-500/5 to-transparent"
                      onClick={() => setActiveTab('quiz')}
                    />
                    <FeatureCard 
                      icon={<Zap size={20} />} 
                      title="Quick Revision" 
                      desc="Key concepts & formulas in 5 minutes."
                      gradient="from-green-500/20 via-green-500/5 to-transparent"
                      onClick={() => setActiveTab('lectures')}
                    />
                  </div>
                )}

                {/* Loading State */}
                {isGenerating && (
                  <div className="flex flex-col items-center justify-center py-20 space-y-6">
                    <div className="relative">
                      <div className="w-16 h-16 border-4 border-purple-500/20 border-t-purple-500 rounded-full animate-spin"></div>
                      <Zap className="absolute inset-0 m-auto text-purple-400 animate-pulse" size={24} />
                    </div>
                    <div className="text-center">
                      <h3 className="text-xl font-bold">Generating Study Material</h3>
                      <p className="text-gray-500">Gemini is analyzing the {detectedSubject} lecture...</p>
                    </div>
                  </div>
                )}

                {/* Results Preview */}
                <AnimatePresence>
                  {currentMaterial && (
                    <motion.div 
                      initial={{ opacity: 0, scale: 0.95 }}
                      animate={{ opacity: 1, scale: 1 }}
                      className="bg-[#12122b]/50 backdrop-blur-xl border border-white/5 rounded-3xl overflow-hidden shadow-2xl"
                    >
                      <div className="p-8 border-bottom border-white/5 bg-[#1a1a3a]/50 flex flex-col md:flex-row md:items-center justify-between gap-6">
                        <div className="space-y-1">
                          <div className="flex items-center gap-2 mb-2">
                            <span className={`px-3 py-1 rounded-full text-[10px] font-bold border ${SUBJECT_COLORS[currentMaterial.subject]}`}>
                              {currentMaterial.subject}
                            </span>
                            <span className="px-3 py-1 rounded-full text-[10px] font-bold bg-white/5 border border-white/10 text-gray-400">
                              {currentMaterial.difficulty}
                            </span>
                          </div>
                          <h3 className="text-2xl font-bold">{currentMaterial.videoTitle}</h3>
                          <div className="flex items-center gap-2 text-gray-500 text-sm">
                            <Clock size={14} /> Created {new Date(currentMaterial.createdAt).toLocaleDateString()}
                          </div>
                        </div>
                        <div className="flex items-center gap-3">
                          <button onClick={saveToLibrary} className="bg-white/5 hover:bg-white/10 border border-white/10 px-6 py-2.5 rounded-xl text-sm font-semibold transition-colors flex items-center gap-2">
                            <Plus size={18} /> Save to Library
                          </button>
                          <button onClick={downloadPDF} className="bg-purple-600 hover:bg-purple-500 px-6 py-2.5 rounded-xl text-sm font-bold transition-transform active:scale-95 flex items-center gap-2 shadow-lg shadow-purple-900/20">
                            <Download size={18} /> Download PDF
                          </button>
                        </div>
                      </div>

                      <div className="p-2 border-y border-white/5 bg-[#0d0d21]/50">
                        <div className="flex overflow-x-auto gap-2 p-1">
                          <TabButton active={studyTab === 'summary'} label="Summary" onClick={() => setStudyTab('summary')} />
                          <TabButton active={studyTab === 'formulas'} label={currentMaterial.subject === 'Biology' ? 'Definitions' : 'Formulas'} onClick={() => setStudyTab('formulas')} />
                          <TabButton active={studyTab === 'flashcards'} label="Flashcards" onClick={() => setStudyTab('flashcards')} />
                          <TabButton active={studyTab === 'quiz'} label="Quiz Mode" onClick={() => setStudyTab('quiz')} />
                          <TabButton active={studyTab === 'revision'} label="Quick Revision" onClick={() => setStudyTab('revision')} />
                        </div>
                      </div>

                      <div className="p-8 min-h-[400px]">
                        <TabContent material={currentMaterial} activeTab={studyTab} onQuizComplete={onQuizComplete} />
                      </div>
                    </motion.div>
                  )}
                </AnimatePresence>

                {/* Local Stats Section */}
                <div className="space-y-6">
                  <h3 className="text-xl font-bold flex items-center gap-2">
                    <BarChart3 className="text-purple-400" size={20} /> Your Progress
                  </h3>
                  <div className="grid grid-cols-1 md:grid-cols-4 gap-6">
                    <StatBox label="Lectures Analyzed" value={savedMaterials.length} unit="Sessions" />
                    <StatBox label="Quizzes Taken" value={stats.quizzesTaken} unit="Tests" />
                    <StatBox label="Experience Points" value={stats.points} unit="XP" />
                    <StatBox label="Study Efficiency" value={savedMaterials.length > 0 ? "85%" : "0%"} unit={savedMaterials.length > 0 ? "High" : "N/A"} />
                  </div>
                </div>
              </motion.div>
            )}

            {activeTab === 'lectures' && (
              <motion.div 
                key="lectures"
                initial={{ opacity: 0, y: 12 }}
                animate={{ opacity: 1, y: 0 }}
                exit={{ opacity: 0, y: -12 }}
                transition={{ duration: 0.3 }}
                className="space-y-8"
              >
                <div className="flex items-center justify-between">
                  <h2 className="text-3xl font-bold">My Study Library</h2>
                  <div className="relative">
                    <Search className="absolute left-3 top-1/2 -translate-y-1/2 text-gray-500" size={18} />
                    <input 
                      type="text" 
                      placeholder="Search topics..." 
                      className="bg-slate-900/50 border border-white/10 rounded-lg py-2 pl-10 pr-4 outline-none focus:border-accent-purple/50 transition-all text-sm w-64 font-medium"
                    />
                  </div>
                </div>

                <div className="grid grid-cols-1 md:grid-cols-4 gap-4">
                  {savedMaterials.length > 0 ? savedMaterials.map((material) => (
                    <div 
                      key={material.id} 
                      className="group glass overflow-hidden hover:bg-white/[0.08] transition-all flex flex-col"
                    >
                      <div className="aspect-video relative bg-slate-900 overflow-hidden">
                        <img 
                          src={`https://img.youtube.com/vi/${material.videoId}/maxresdefault.jpg`} 
                          alt="thumbnail" 
                          className="w-full h-full object-cover opacity-40 group-hover:scale-105 transition-transform"
                          referrerPolicy="no-referrer"
                        />
                        <div className="absolute inset-0 bg-gradient-to-t from-bg-deep to-transparent"></div>
                        <div className="absolute top-3 left-3 flex gap-2">
                           <span className={`px-2 py-0.5 rounded-full text-[9px] font-bold border ${SUBJECT_COLORS[material.subject]}`}>
                            {material.subject}
                          </span>
                        </div>
                      </div>
                      <div className="p-5 space-y-4 flex-1 flex flex-col">
                        <h4 className="font-bold line-clamp-2 leading-tight flex-1">{material.videoTitle}</h4>
                        <div className="flex items-center justify-between">
                          <button 
                            onClick={() => { setCurrentMaterial(material); setActiveTab('dashboard'); }}
                            className="text-xs font-bold text-purple-400 hover:text-purple-300 flex items-center gap-1"
                          >
                            Open Details <ChevronRight size={14} />
                          </button>
                          <button 
                            onClick={() => deleteMaterial(material.id)}
                            className="p-2 text-gray-500 hover:text-red-400 transition-colors"
                          >
                            <Trash2 size={16} />
                          </button>
                        </div>
                      </div>
                    </div>
                  )) : (
                    <div className="col-span-full py-20 text-center space-y-4">
                      <div className="w-16 h-16 bg-[#1a1a3a] rounded-full flex items-center justify-center mx-auto">
                        <History className="text-gray-600" />
                      </div>
                      <p className="text-gray-500">Your saved lectures will appear here. Start by summarizing a video!</p>
                    </div>
                  )}
                </div>
              </motion.div>
            )}

            {activeTab === 'flashcards' && (
              <motion.div
                key="flashcards"
                initial={{ opacity: 0, y: 12 }}
                animate={{ opacity: 1, y: 0 }}
                exit={{ opacity: 0, y: -12 }}
                transition={{ duration: 0.3 }}
              >
                <FlashcardsPage savedMaterials={savedMaterials} />
              </motion.div>
            )}

            {activeTab === 'quiz' && (
              <motion.div
                key="quiz"
                initial={{ opacity: 0, y: 12 }}
                animate={{ opacity: 1, y: 0 }}
                exit={{ opacity: 0, y: -12 }}
                transition={{ duration: 0.3 }}
              >
                <QuizPage savedMaterials={savedMaterials} onQuizComplete={onQuizComplete} />
              </motion.div>
            )}

            {activeTab === 'notes' && (
              <motion.div
                key="notes"
                initial={{ opacity: 0, y: 12 }}
                animate={{ opacity: 1, y: 0 }}
                exit={{ opacity: 0, y: -12 }}
                transition={{ duration: 0.3 }}
              >
                <NotesPage savedMaterials={savedMaterials} setCurrentMaterial={(m) => { setCurrentMaterial(m); setActiveTab('dashboard'); }} />
              </motion.div>
            )}

            {activeTab === 'progress' && (
              <motion.div
                key="progress"
                initial={{ opacity: 0, y: 12 }}
                animate={{ opacity: 1, y: 0 }}
                exit={{ opacity: 0, y: -12 }}
                transition={{ duration: 0.3 }}
              >
                <ProgressPage savedMaterials={savedMaterials} />
              </motion.div>
            )}
          </AnimatePresence>
        </div>
      </main>
    </div>
  );
}

// --- Sub-components ---

function SidebarLink({ icon, label, active, onClick }: { icon: ReactNode, label: string, active?: boolean, onClick: () => void }) {
  return (
    <button 
      onClick={onClick}
      className={`w-full flex items-center gap-3 px-8 py-3.5 text-sm font-semibold transition-all cursor-pointer ${
        active 
          ? 'nav-item-active text-white' 
          : 'text-slate-500 hover:text-slate-300 hover:bg-white/5'
      }`}
    >
      <span className={active ? 'text-accent-purple' : ''}>{icon}</span>
      {label}
    </button>
  );
}

function FeatureCard({ icon, title, desc, gradient, onClick }: { icon: ReactNode, title: string, desc: string, gradient: string, onClick?: () => void }) {
  return (
    <button 
      onClick={onClick}
      className={`glass feature-card p-6 flex flex-col gap-3 transition-all text-left w-full hover:bg-white/[0.08] group relative overflow-hidden`}
    >
      <div className={`absolute inset-0 bg-gradient-to-br ${gradient} opacity-0 group-hover:opacity-100 transition-opacity`}></div>
      <div className="relative z-10 w-10 h-10 rounded-lg bg-white/5 flex items-center justify-center text-slate-300 group-hover:text-white transition-colors">
        {icon}
      </div>
      <div className="relative z-10">
        <h4 className="font-bold text-white mb-1">{title}</h4>
        <p className="text-[11px] text-slate-400 leading-relaxed font-medium">{desc}</p>
      </div>
    </button>
  );
}

function StatBox({ label, value, unit }: { label: string, value: string | number, unit: string }) {
  return (
    <div className="p-6 rounded-2xl bg-[#12122b] border border-white/5 flex flex-col justify-between">
      <p className="text-xs text-gray-500 font-medium">{label}</p>
      <div className="flex items-baseline gap-2 mt-2">
        <span className="text-3xl font-black text-white">{value}</span>
        <span className="text-[10px] uppercase tracking-wider text-purple-400 font-bold">{unit}</span>
      </div>
    </div>
  );
}

function TabButton({ active, label, onClick }: { active: boolean, label: string, onClick: () => void }) {
  return (
    <button 
      onClick={onClick}
      className={`px-6 py-2.5 rounded-lg text-xs font-bold whitespace-nowrap transition-all ${
        active 
          ? 'bg-white/10 text-white border border-white/10' 
          : 'text-gray-500 hover:text-gray-400'
      }`}
    >
      {label}
    </button>
  );
}

function TabContent({ material, activeTab, onQuizComplete }: { material: StudyMaterial, activeTab: string, onQuizComplete?: (score: number) => void }) {
  if (activeTab === 'summary') {
    return (
      <div className="space-y-8 animate-in fade-in slide-in-from-bottom-4 duration-500">
        <div className="prose prose-invert max-w-none">
          {material.summary.split('\n\n').map((p, i) => (
            <p key={i} className="text-gray-300 text-lg leading-relaxed mb-6">{p}</p>
          ))}
        </div>
        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          {material.keyConcepts.map((concept, i) => (
            <div key={i} className="flex items-start gap-3 p-4 rounded-xl bg-white/5 border border-white/5">
              <div className="w-6 h-6 rounded-full bg-purple-500/20 text-purple-400 flex items-center justify-center text-[10px] font-bold flex-shrink-0 mt-0.5">
                {i + 1}
              </div>
              <span className="text-sm text-gray-300">{concept}</span>
            </div>
          ))}
        </div>
      </div>
    );
  }

  if (activeTab === 'formulas') {
    return (
      <div className="grid grid-cols-1 md:grid-cols-2 gap-6 animate-in fade-in duration-500">
        {material.formulas.map((item, i) => (
          <div key={i} className="p-6 rounded-2xl bg-white/5 border border-white/5 space-y-4">
            <h4 className="font-bold text-blue-400 text-lg">{item.name}</h4>
            <div className="p-4 rounded-xl bg-black/40 font-mono text-center text-xl text-white border border-white/5 overflow-x-auto">
              {item.formula}
            </div>
            <p className="text-sm text-gray-500 leading-relaxed">{item.description}</p>
          </div>
        ))}
      </div>
    );
  }

  if (activeTab === 'flashcards') {
    return (
      <div className="max-w-xl mx-auto py-10">
        <FlashcardCarousel items={material.flashcards} />
      </div>
    );
  }

  if (activeTab === 'quiz') {
    return (
      <div className="max-w-3xl mx-auto">
        <QuizEngine questions={material.quiz} onQuizComplete={onQuizComplete} />
      </div>
    );
  }

  if (activeTab === 'revision') {
    return (
      <div className="space-y-3 animate-in fade-in duration-500">
        {material.quickRevision.map((point, i) => (
          <div key={i} className="flex items-center gap-4 p-4 rounded-xl bg-white/5 hover:bg-white/10 transition-colors group">
            <CheckCircle2 className="text-green-500 flex-shrink-0 group-hover:scale-110 transition-transform" size={20} />
            <p className="text-gray-300 font-medium">{point}</p>
          </div>
        ))}
      </div>
    );
  }

  return null;
}

function FlashcardCarousel({ items }: { items: { question: string, answer: string }[] }) {
  const [currentIndex, setCurrentIndex] = useState(0);
  const [isFlipped, setIsFlipped] = useState(false);

  return (
    <div className="space-y-12">
      <div 
        className="relative h-[350px] w-full perspective-lg cursor-pointer"
        onClick={() => setIsFlipped(!isFlipped)}
      >
        <motion.div 
          className="w-full h-full relative"
          transition={{ duration: 0.6, type: "spring", stiffness: 260, damping: 20 }}
          animate={{ rotateY: isFlipped ? 180 : 0 }}
          style={{ transformStyle: 'preserve-3d' }}
        >
          {/* Front */}
          <div className="absolute inset-0 bg-[#1a1a3a] border-2 border-white/10 rounded-3xl p-10 flex flex-col items-center justify-center text-center backface-hidden shadow-2xl">
            <div className="text-xs uppercase tracking-widest text-purple-400 font-bold mb-6">Question {currentIndex + 1}</div>
            <h4 className="text-2xl font-bold leading-tight">{items[currentIndex].question}</h4>
            <div className="mt-10 text-[10px] text-gray-500 uppercase tracking-widest flex items-center gap-2">
              <RotateCcw size={12} /> Click to reveal answer
            </div>
          </div>
          {/* Back */}
          <div className="absolute inset-0 bg-gradient-to-br from-indigo-900 to-purple-900 border-2 border-white/20 rounded-3xl p-10 flex flex-col items-center justify-center text-center backface-hidden rotate-y-180 shadow-2xl">
            <div className="text-xs uppercase tracking-widest text-white/60 font-bold mb-6">Answer</div>
            <p className="text-xl font-medium leading-relaxed">{items[currentIndex].answer}</p>
            <div className="mt-10 flex gap-3">
              <button className="px-4 py-2 rounded-lg bg-green-500/20 text-green-400 text-xs font-bold border border-green-500/20 shadow-lg shadow-green-500/10">Got it!</button>
              <button className="px-4 py-2 rounded-lg bg-red-500/20 text-red-400 text-xs font-bold border border-red-500/20 shadow-lg shadow-red-500/10">Need review</button>
            </div>
          </div>
        </motion.div>
      </div>

      <div className="flex items-center justify-between gap-6">
        <button 
          onClick={() => { setCurrentIndex(prev => Math.max(0, prev - 1)); setIsFlipped(false); }}
          className="p-3 rounded-full bg-white/5 hover:bg-white/10 transition-colors disabled:opacity-30"
          disabled={currentIndex === 0}
        >
          <X className="rotate-45" size={24} />
        </button>
        <div className="flex gap-1.5">
          {items.map((_, i) => (
            <div key={i} className={`w-2 h-2 rounded-full transition-all ${i === currentIndex ? 'bg-purple-500 w-6' : 'bg-white/10'}`}></div>
          ))}
        </div>
        <button 
          onClick={() => { setCurrentIndex(prev => (prev + 1) % items.length); setIsFlipped(false); }}
          className="p-3 rounded-full bg-purple-600 hover:bg-purple-500 transition-colors shadow-lg shadow-purple-900/20"
        >
          <ChevronRight size={24} />
        </button>
      </div>
    </div>
  );
}

function QuizEngine({ questions, onQuizComplete }: { questions: any[], onQuizComplete?: (score: number) => void }) {
  const [currentIdx, setCurrentIdx] = useState(0);
  const [selectedIdx, setSelectedIdx] = useState<number | null>(null);
  const [isAnswered, setIsAnswered] = useState(false);
  const [score, setScore] = useState(0);
  const [showResult, setShowResult] = useState(false);
  const [timeLeft, setTimeLeft] = useState(15);
  
  useEffect(() => {
    if (showResult || isAnswered) return;
    if (timeLeft === 0) {
      handleAnswer(-1);
      return;
    }
    const timer = setInterval(() => setTimeLeft(t => t - 1), 1000);
    return () => clearInterval(timer);
  }, [timeLeft, isAnswered, showResult]);

  useEffect(() => {
    if (showResult && onQuizComplete) {
      onQuizComplete(score);
    }
  }, [showResult]);

  const handleAnswer = (idx: number) => {
    setSelectedIdx(idx);
    setIsAnswered(true);
    if (idx === questions[currentIdx].correctIndex) {
      setScore(s => s + 1);
    }
  };

  const nextQuestion = () => {
    if (currentIdx < questions.length - 1) {
      setCurrentIdx(currentIdx + 1);
      setSelectedIdx(null);
      setIsAnswered(false);
      setTimeLeft(15);
    } else {
      setShowResult(true);
    }
  };

  if (showResult) {
    return (
      <div className="text-center space-y-10 py-10 animate-in zoom-in duration-500">
        <div className="relative w-48 h-48 mx-auto">
           <svg className="w-full h-full transform -rotate-90">
            <circle cx="96" cy="96" r="88" fill="transparent" stroke="rgba(255,255,255,0.05)" strokeWidth="12" />
            <circle cx="96" cy="96" r="88" fill="transparent" stroke="#a855f7" strokeWidth="12" strokeDasharray={552} strokeDashoffset={552 - (552 * score / questions.length)} strokeLinecap="round" className="transition-all duration-1000 ease-out" />
          </svg>
          <div className="absolute inset-0 flex flex-col items-center justify-center">
            <span className="text-5xl font-black text-white">{Math.round((score / questions.length) * 100)}%</span>
            <span className="text-[10px] font-bold text-purple-400 tracking-widest mt-1">ACCURACY</span>
          </div>
        </div>
        <div className="space-y-4">
          <h3 className="text-3xl font-black">Quiz Completed!</h3>
          <p className="text-gray-400">You scored {score} out of {questions.length} correct.</p>
        </div>
        <button 
          onClick={() => { setCurrentIdx(0); setScore(0); setShowResult(false); setTimeLeft(15); setIsAnswered(false); setSelectedIdx(null); }}
          className="bg-purple-600 hover:bg-purple-500 px-10 py-4 rounded-2xl font-bold transition-transform active:scale-95 shadow-xl shadow-purple-900/30"
        >
          Retake Quiz
        </button>
      </div>
    );
  }

  const q = questions[currentIdx];

  return (
    <div className="space-y-8 animate-in slide-in-from-right-8 duration-500">
      <div className="flex items-center justify-between">
        <div className="space-y-1">
          <span className="text-[10px] font-black text-purple-400 tracking-widest">QUESTION {currentIdx + 1} OF {questions.length}</span>
          <div className="flex gap-1">
            {questions.map((_, i) => (
              <div key={i} className={`h-1 rounded-full transition-all ${i === currentIdx ? 'bg-purple-500 w-8' : i < currentIdx ? 'bg-purple-500/40 w-4' : 'bg-white/10 w-4'}`}></div>
            ))}
          </div>
        </div>
        <div className={`w-12 h-12 rounded-xl flex items-center justify-center font-black text-lg border-2 ${timeLeft < 5 ? 'text-red-400 border-red-400/20 animate-pulse' : 'text-blue-400 border-blue-400/20'}`}>
          {timeLeft}s
        </div>
      </div>

      <h4 className="text-2xl font-bold leading-tight">{q.question}</h4>

      <div className="space-y-3">
        {q.options.map((option: string, i: number) => (
          <button 
            key={i}
            disabled={isAnswered}
            onClick={() => handleAnswer(i)}
            className={`w-full text-left p-6 rounded-xl border transition-all flex items-center justify-between group ${
              isAnswered 
                ? i === q.correctIndex 
                  ? 'bg-green-500/10 border-green-500/50 text-green-400' 
                  : i === selectedIdx 
                    ? 'bg-red-500/10 border-red-500/50 text-red-400' 
                    : 'bg-white/5 border-white/5 opacity-40'
                : 'bg-slate-900/50 border-white/10 hover:border-accent-purple/50 text-slate-300'
            }`}
          >
            <span className="font-medium text-lg">{option}</span>
            {isAnswered && i === q.correctIndex && <CheckCircle2 size={24} />}
            {isAnswered && i === selectedIdx && i !== q.correctIndex && <AlertCircle size={24} />}
          </button>
        ))}
      </div>

      {isAnswered && (
        <motion.div 
          initial={{ opacity: 0, y: 10 }}
          animate={{ opacity: 1, y: 0 }}
          className="p-6 rounded-2xl bg-white/5 border border-white/10 space-y-4"
        >
          <p className="text-sm font-bold text-gray-400 uppercase tracking-widest mb-1 flex items-center gap-2">
            Explanation
          </p>
          <p className="text-gray-300 leading-relaxed">{q.explanation}</p>
          <button 
            onClick={nextQuestion}
            className="w-full bg-white text-[#0a0a1a] py-3 rounded-xl font-bold hover:bg-gray-100 transition-colors mt-2"
          >
            {currentIdx === questions.length - 1 ? 'See Results' : 'Next Question'}
          </button>
        </motion.div>
      )}
    </div>
  );
}

// --- Specific Pages ---

function FlashcardsPage({ savedMaterials }: { savedMaterials: StudyMaterial[] }) {
  const [selectedMaterial, setSelectedMaterial] = useState<StudyMaterial | null>(null);

  if (selectedMaterial) {
    return (
      <div className="space-y-8">
        <button onClick={() => setSelectedMaterial(null)} className="text-gray-500 hover:text-white flex items-center gap-2 text-sm font-medium">
          <X size={16} /> Close Session
        </button>
        <div className="max-w-xl mx-auto">
          <FlashcardCarousel items={selectedMaterial.flashcards} />
        </div>
      </div>
    );
  }

  return (
    <div className="space-y-8">
      <h2 className="text-3xl font-bold">Active Recall Center</h2>
      <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
        {savedMaterials.map(m => (
          <div key={m.id} className="p-6 glass flex items-center justify-between group hover:bg-white/[0.08] transition-all">
            <div className="space-y-1">
              <span className={`px-2 py-0.5 rounded-full text-[9px] font-bold border ${SUBJECT_COLORS[m.subject]}`}>{m.subject}</span>
              <h4 className="font-bold text-white mt-2 leading-tight">{m.videoTitle}</h4>
              <p className="text-xs text-slate-500 font-medium">{m.flashcards.length} cards available</p>
            </div>
            <button onClick={() => setSelectedMaterial(m)} className="p-3 rounded-xl hover:accent-gradient hover:text-white text-slate-400 transition-all">
               <ChevronRight size={20} />
            </button>
          </div>
        ))}
        {savedMaterials.length === 0 && (
          <div className="col-span-full py-20 text-center space-y-4">
            <CreditCard className="mx-auto text-slate-700" size={48} />
            <p className="text-slate-500 font-medium text-lg">Flashcards section</p>
            <p className="text-slate-600 text-sm">Save a lecture to generate smart flashcards automatically.</p>
          </div>
        )}
      </div>
    </div>
  );
}

function QuizPage({ savedMaterials, onQuizComplete }: { savedMaterials: StudyMaterial[], onQuizComplete: (score: number) => void }) {
  const [selectedMaterial, setSelectedMaterial] = useState<StudyMaterial | null>(null);

  if (selectedMaterial) {
    return (
      <div className="space-y-8">
        <button onClick={() => setSelectedMaterial(null)} className="text-gray-500 hover:text-white flex items-center gap-2 text-sm font-medium">
          <X size={16} /> Quit Quiz
        </button>
        <div className="max-w-2xl mx-auto">
          <QuizEngine questions={selectedMaterial.quiz} onQuizComplete={onQuizComplete} />
        </div>
      </div>
    );
  }

  return (
    <div className="space-y-8">
      <h2 className="text-3xl font-bold">Concept Practice</h2>
      <div className="grid grid-cols-1 md:grid-cols-3 gap-6">
        {savedMaterials.map(m => (
          <div key={m.id} className="p-6 glass space-y-4 hover:bg-white/[0.08] transition-all">
            <div className="w-10 h-10 rounded-lg bg-green-500/20 flex items-center justify-center text-green-400">
              <Gamepad2 size={20} />
            </div>
            <div className="space-y-1">
              <h4 className="font-bold text-white line-clamp-2 leading-tight">{m.videoTitle}</h4>
              <p className="text-[11px] text-slate-500 font-bold uppercase tracking-wider">{m.subject} • {m.quiz.length} Questions</p>
            </div>
            <button onClick={() => setSelectedMaterial(m)} className="w-full py-2.5 rounded-lg accent-gradient text-[11px] font-black tracking-widest text-white shadow-lg shadow-purple-500/20 active:scale-[0.98] transition-all">
              START TEST
            </button>
          </div>
        ))}
        {savedMaterials.length === 0 && (
          <div className="col-span-full py-20 text-center space-y-4">
            <Gamepad2 className="mx-auto text-slate-700" size={48} />
            <p className="text-slate-500 font-medium text-lg">Start quiz here</p>
            <p className="text-slate-600 text-sm">Summarize a lecture to generate quiz questions based on the content.</p>
          </div>
        )}
      </div>
    </div>
  );
}

function NotesPage({ savedMaterials, setCurrentMaterial }: { savedMaterials: StudyMaterial[], setCurrentMaterial: (m: StudyMaterial) => void }) {
  return (
    <div className="space-y-8">
       <h2 className="text-3xl font-bold">My Study Notes</h2>
        <div className="space-y-4">
          {savedMaterials.map(m => (
            <div key={m.id} className="p-5 glass flex items-center gap-6 group hover:bg-white/[0.08] transition-all">
              <div className={`w-12 h-12 rounded-xl flex items-center justify-center border ${SUBJECT_COLORS[m.subject]} bg-opacity-5 flex-shrink-0`}>
                <FileText size={20} />
              </div>
              <div className="flex-1 space-y-0.5">
                <h4 className="font-bold text-base leading-tight">{m.videoTitle}</h4>
                <p className="text-[11px] font-bold text-slate-500 uppercase tracking-widest">{m.subject} • {Math.ceil(m.summary.length / 500)} MIN READ</p>
              </div>
              <button 
                onClick={() => setCurrentMaterial(m)}
                className="px-6 py-2 rounded-lg bg-white/5 hover:bg-white/10 text-[10px] font-black tracking-widest text-slate-300 transition-all border border-white/5 uppercase"
              >
                Read Notes
              </button>
            </div>
          ))}
          {savedMaterials.length === 0 && (
            <div className="col-span-full py-20 text-center space-y-4">
              <FileText className="mx-auto text-slate-700" size={48} />
              <p className="text-slate-500 font-medium text-lg">Your notes</p>
              <p className="text-slate-600 text-sm">All your generated structured notes will be organized here.</p>
            </div>
          )}
       </div>
    </div>
  );
}

function ProgressPage({ savedMaterials }: { savedMaterials: StudyMaterial[] }) {
  const subjects: Subject[] = ['Physics', 'Chemistry', 'Maths', 'Biology'];
  const getSubjectProgress = (s: Subject) => {
    const total = savedMaterials.length;
    if (total === 0) return 0;
    const count = savedMaterials.filter(m => m.subject === s).length;
    return Math.round((count / total) * 100);
  };

  return (
    <div className="space-y-8 animate-in fade-in duration-500">
      <div className="flex items-center justify-between">
        <h2 className="text-3xl font-bold">Learning Analytics</h2>
        <p className="text-slate-500 text-sm font-medium">Your progress analytics</p>
      </div>
      <div className="grid grid-cols-1 md:grid-cols-3 gap-6">
        <div className="md:col-span-2 glass p-8 flex flex-col gap-6">
          <div className="flex justify-between items-center">
            <h3 className="font-bold text-lg">Study Progress</h3>
            <div className="text-xs text-slate-400 font-medium">Subject Weighted Distribution</div>
          </div>
          <div className="space-y-6">
            {subjects.map(s => {
              const progress = getSubjectProgress(s);
              const color = s === 'Physics' ? 'text-blue-400' : s === 'Chemistry' ? 'text-green-400' : s === 'Maths' ? 'text-orange-400' : 'text-red-400';
              return (
                <div key={s} className="space-y-2">
                  <div className="flex justify-between items-center text-xs font-bold">
                    <span className={color}>{s}</span>
                    <span className="text-slate-300">{progress}%</span>
                  </div>
                  <div className="chart-bar">
                    <motion.div 
                      initial={{ width: 0 }}
                      animate={{ width: `${progress}%` }}
                      transition={{ duration: 1, ease: "easeOut" }}
                      className="chart-fill"
                    ></motion.div>
                  </div>
                </div>
              );
            })}
          </div>
        </div>

        <div className="glass p-8 flex flex-col items-center justify-center gap-6 text-center">
          <div className="space-y-1">
            <div className="text-5xl font-black text-white">{savedMaterials.length}</div>
            <div className="text-[10px] text-slate-400 uppercase tracking-[0.2em] font-bold">Lectures Saved</div>
          </div>
          <div className="w-full h-px bg-white/10"></div>
          <div className="space-y-1">
            <div className="text-5xl font-black text-white">85%</div>
            <div className="text-[10px] text-slate-400 uppercase tracking-[0.2em] font-bold">Quiz Accuracy</div>
          </div>
        </div>
      </div>
    </div>
  );
}
