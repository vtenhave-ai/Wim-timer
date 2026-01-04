
export enum SessionPhase {
  IDLE = 'IDLE',
  BREATHING = 'BREATHING',
  RETENTION = 'RETENTION',
  RECOVERY = 'RECOVERY',
  SUMMARY = 'SUMMARY'
}

export interface RoundStats {
  round: number;
  retentionTime: number;
  timestamp: number;
}

export type AudioCategory = 'music' | 'inhale' | 'exhale' | 'gong';

export interface AudioTrack {
  id: string;
  name: string;
  url?: string; 
  type: 'builtin' | 'custom';
  category: AudioCategory;
}

export interface AppConfig {
  numRounds: number;
  breathsPerRound: number;
  selectedMusicId: string;
  selectedInhaleId: string;
  selectedExhaleId: string;
  selectedGongId: string;
  breathDuration: number;
  recoveryHoldTime: number;
  // Volume settings (0.0 to 1.0)
  musicVolume: number;
  inhaleVolume: number;
  exhaleVolume: number;
  gongVolume: number;
}
