
import React, { useState, useEffect, useCallback, useRef } from 'react';
import { SessionPhase, RoundStats, AppConfig, AudioTrack, AudioCategory } from './types';
import { Settings, Play, Ghost } from 'lucide-react';
import BreathingView from './components/BreathingView';
import RetentionView from './components/RetentionView';
import RecoveryView from './components/RecoveryView';
import SummaryView from './components/SummaryView';
import SettingsModal from './components/SettingsModal';

// --- IndexedDB Helpers ---
const DB_NAME = 'WimTimerDB';
const STORE_NAME = 'audio_files';

const initDB = (): Promise<IDBDatabase> => {
  return new Promise((resolve, reject) => {
    const request = indexedDB.open(DB_NAME, 1);
    request.onupgradeneeded = () => request.result.createObjectStore(STORE_NAME, { keyPath: 'id' });
    request.onsuccess = () => resolve(request.result);
    request.onerror = () => reject(request.error);
  });
};

const saveAudioFile = async (track: { id: string, name: string, blob: Blob, category: AudioCategory }) => {
  const db = await initDB();
  return new Promise((resolve, reject) => {
    const transaction = db.transaction(STORE_NAME, 'readwrite');
    transaction.objectStore(STORE_NAME).put(track);
    transaction.oncomplete = () => resolve(true);
    transaction.onerror = () => reject(transaction.error);
  });
};

const getAllStoredAudio = async (): Promise<any[]> => {
  const db = await initDB();
  return new Promise((resolve, reject) => {
    const transaction = db.transaction(STORE_NAME, 'readonly');
    const request = transaction.objectStore(STORE_NAME).getAll();
    request.onsuccess = () => resolve(request.result);
    request.onerror = () => reject(request.error);
  });
};

const App: React.FC = () => {
  const [phase, setPhase] = useState<SessionPhase>(SessionPhase.IDLE);
  const [currentRound, setCurrentRound] = useState(1);
  const [currentSessionStats, setCurrentSessionStats] = useState<RoundStats[]>([]);
  const [globalHistory, setGlobalHistory] = useState<RoundStats[]>([]);
  const audioContextStarted = useRef(false);
  
  const [customTracks, setCustomTracks] = useState<AudioTrack[]>([]);
  const [config, setConfig] = useState<AppConfig>({
    numRounds: 3,
    breathsPerRound: 30,
    selectedMusicId: 'builtin-1',
    selectedInhaleId: 'none',
    selectedExhaleId: 'none',
    selectedGongId: 'builtin-gong',
    breathDuration: 3500,
    recoveryHoldTime: 15000,
    musicVolume: 0.5,
    inhaleVolume: 0.8,
    exhaleVolume: 0.8,
    gongVolume: 1.0
  });
  
  const [showSettings, setShowSettings] = useState(false);

  useEffect(() => {
    const savedConfig = localStorage.getItem('wim_config');
    if (savedConfig) {
      const parsed = JSON.parse(savedConfig);
      setConfig(prev => ({ 
        ...prev, 
        ...parsed,
        musicVolume: parsed.musicVolume ?? 0.5,
        inhaleVolume: parsed.inhaleVolume ?? 0.8,
        exhaleVolume: parsed.exhaleVolume ?? 0.8,
        gongVolume: parsed.gongVolume ?? 1.0
      }));
    }

    const savedHistory = localStorage.getItem('wim_history');
    if (savedHistory) setGlobalHistory(JSON.parse(savedHistory));

    const loadAudio = async () => {
      try {
        const stored = await getAllStoredAudio();
        const tracks: AudioTrack[] = stored.map(item => ({
          id: item.id,
          name: item.name,
          category: item.category,
          type: 'custom',
          url: URL.createObjectURL(item.blob)
        }));
        setCustomTracks(tracks);
      } catch (e) {
        console.error("Fout bij laden audio uit DB", e);
      }
    };
    loadAudio();
  }, []);

  const saveConfig = (newConfig: AppConfig) => {
    setConfig(newConfig);
    localStorage.setItem('wim_config', JSON.stringify(newConfig));
  };

  const initAudio = () => {
    if (!audioContextStarted.current) {
      const AudioContextClass = (window.AudioContext || (window as any).webkitAudioContext);
      if (AudioContextClass) {
        const ctx = new AudioContextClass();
        ctx.resume();
        audioContextStarted.current = true;
      }
    }
  };

  const handleAddTrack = async (file: File, category: AudioCategory) => {
    const id = `${category}-${Date.now()}`;
    const trackData = {
      id,
      name: file.name.replace(/\.[^/.]+$/, ""),
      blob: file,
      category
    };
    await saveAudioFile(trackData);
    
    const newTrack: AudioTrack = {
      id,
      name: trackData.name,
      category,
      type: 'custom',
      url: URL.createObjectURL(file)
    };
    setCustomTracks(prev => [...prev, newTrack]);
    
    const updatedConfig = { ...config };
    if (category === 'music') updatedConfig.selectedMusicId = id;
    if (category === 'inhale') updatedConfig.selectedInhaleId = id;
    if (category === 'exhale') updatedConfig.selectedExhaleId = id;
    if (category === 'gong') updatedConfig.selectedGongId = id;
    saveConfig(updatedConfig);
  };

  const startSession = () => {
    initAudio();
    setCurrentSessionStats([]);
    setCurrentRound(1);
    setPhase(SessionPhase.BREATHING);
  };

  const endSessionManually = useCallback(() => {
    setPhase(SessionPhase.SUMMARY);
  }, []);

  const handleRetentionFinished = (time: number) => {
    const newStat: RoundStats = { round: currentRound, retentionTime: time, timestamp: Date.now() };
    const newStats = [...currentSessionStats, newStat];
    setCurrentSessionStats(newStats);
    
    const updatedHistory = [newStat, ...globalHistory].slice(0, 50);
    setGlobalHistory(updatedHistory);
    localStorage.setItem('wim_history', JSON.stringify(updatedHistory));

    setPhase(SessionPhase.RECOVERY);
  };

  const handleRecoveryFinished = () => {
    if (currentRound < config.numRounds) {
      setCurrentRound(prev => prev + 1);
      setPhase(SessionPhase.BREATHING);
    } else {
      setPhase(SessionPhase.SUMMARY);
    }
  };

  const allTracks: AudioTrack[] = [
    { id: 'builtin-1', name: 'Deep Space (Synth)', type: 'builtin', category: 'music' },
    { id: 'builtin-gong', name: 'Oosterse Gong', type: 'builtin', category: 'gong' },
    { id: 'none', name: 'Geen geluid', type: 'builtin', category: 'music' },
    ...customTracks
  ];

  const getTrackById = (id: string) => allTracks.find(t => t.id === id);

  return (
    <div className="flex flex-col h-screen w-full bg-slate-950 text-white overflow-hidden relative">
      <div className="absolute top-[-10%] left-[-10%] w-[50%] h-[50%] bg-blue-600 rounded-full blur-[120px] opacity-20 pointer-events-none"></div>
      
      <header className="px-6 pt-[env(safe-area-inset-top,3rem)] pb-4 flex justify-between items-center z-10">
        <div className="flex items-center gap-2">
          <div className="w-8 h-8 bg-blue-500 rounded-lg flex items-center justify-center shadow-lg shadow-blue-500/20">
            <Ghost size={20} className="text-white" />
          </div>
          <h1 className="text-xl font-bold tracking-tight uppercase">Wim Timer</h1>
        </div>
        <button onClick={() => { initAudio(); setShowSettings(true); }} className="p-3 bg-white/10 rounded-full active:scale-90 transition-all">
          <Settings size={20} />
        </button>
      </header>

      <main className="flex-1 flex flex-col items-center justify-center px-6 z-10 overflow-y-auto">
        {phase === SessionPhase.IDLE && (
          <div className="text-center space-y-8 animate-in fade-in zoom-in duration-500 w-full max-w-sm py-4">
            <div className="space-y-2">
              <h2 className="text-4xl font-extrabold tracking-tighter">Klaar?</h2>
              <p className="text-slate-400">Neem een moment voor jezelf.</p>
            </div>
            <button onClick={startSession} className="mx-auto flex items-center justify-center w-28 h-28 bg-blue-500 rounded-full shadow-2xl active:scale-90 transition-all">
              <Play size={40} fill="white" className="ml-1" />
            </button>
          </div>
        )}

        {phase === SessionPhase.BREATHING && (
          <BreathingView 
            round={currentRound} 
            breathDuration={config.breathDuration}
            targetBreaths={config.breathsPerRound}
            inhaleTrack={getTrackById(config.selectedInhaleId)}
            exhaleTrack={getTrackById(config.selectedExhaleId)}
            inhaleVolume={config.inhaleVolume}
            exhaleVolume={config.exhaleVolume}
            onFinished={() => setPhase(SessionPhase.RETENTION)} 
            onEndSession={endSessionManually}
          />
        )}

        {phase === SessionPhase.RETENTION && (
          <RetentionView 
            round={currentRound} 
            musicTrack={getTrackById(config.selectedMusicId)}
            gongTrack={getTrackById(config.selectedGongId)}
            musicVolume={config.musicVolume}
            gongVolume={config.gongVolume}
            onFinished={handleRetentionFinished} 
            onEndSession={endSessionManually}
          />
        )}

        {phase === SessionPhase.RECOVERY && (
          <RecoveryView 
            holdTime={config.recoveryHoldTime} 
            inhaleTrack={getTrackById(config.selectedInhaleId)}
            exhaleTrack={getTrackById(config.selectedExhaleId)}
            inhaleVolume={config.inhaleVolume}
            exhaleVolume={config.exhaleVolume}
            onFinished={handleRecoveryFinished} 
          />
        )}

        {phase === SessionPhase.SUMMARY && (
          <SummaryView stats={currentSessionStats} onRestart={() => setPhase(SessionPhase.IDLE)} />
        )}
      </main>

      {showSettings && (
        <SettingsModal 
          config={config} 
          customTracks={customTracks}
          onSave={saveConfig} 
          onAddTrack={handleAddTrack}
          onClose={() => setShowSettings(false)} 
        />
      )}
    </div>
  );
};

export default App;
