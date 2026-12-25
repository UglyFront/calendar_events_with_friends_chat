import { useEffect, useMemo, useRef, useState, type MouseEvent } from 'react';
import { Pause, Play } from 'lucide-react';
import { cx } from '../lib/format';

const BAR_COUNT = 26;

/** Детерминированная «волна» для конкретного файла: одинаковые полоски при каждом рендере. */
function buildWave(seed: string): number[] {
  let hash = 0;
  for (let i = 0; i < seed.length; i += 1) {
    hash = (hash * 31 + seed.charCodeAt(i)) | 0;
  }
  const bars: number[] = [];
  for (let i = 0; i < BAR_COUNT; i += 1) {
    hash = (Math.imul(hash, 1664525) + 1013904223) | 0;
    const noise = Math.abs(hash % 100) / 100; // 0..1
    // Плавная огибающая «речи» + немного шума
    const envelope = 0.45 + 0.55 * Math.sin(((i + 0.5) / BAR_COUNT) * Math.PI);
    const height = Math.round(26 + (noise * 0.65 + 0.35) * envelope * 70);
    bars.push(Math.min(100, Math.max(22, height)));
  }
  return bars;
}

function formatClock(seconds: number): string {
  if (!Number.isFinite(seconds) || seconds <= 0) return '0:00';
  const total = Math.floor(seconds);
  const minutes = Math.floor(total / 60);
  const rest = total % 60;
  return `${minutes}:${String(rest).padStart(2, '0')}`;
}

interface AudioPlayerProps {
  src: string;
  seed?: string;
  className?: string;
}

/**
 * Кастомный аудиоплеер для голосовых и аудио-вложений:
 * кнопка play/pause, волна с перемоткой (клик + стрелки/Home/End), таймер.
 */
export default function AudioPlayer({ src, seed, className }: AudioPlayerProps) {
  const audioRef = useRef<HTMLAudioElement>(null);
  const [playing, setPlaying] = useState(false);
  const [current, setCurrent] = useState(0);
  const [duration, setDuration] = useState(0);

  const heights = useMemo(() => buildWave(seed || src), [seed, src]);

  const finiteDuration = Number.isFinite(duration) && duration > 0 ? duration : 0;
  const progress = finiteDuration > 0 ? Math.min(1, current / finiteDuration) : 0;
  const playedBars = Math.round(progress * BAR_COUNT);

  // Останавливаем воспроизведение при размонтировании (например, при уходе из чата)
  useEffect(
    () => () => {
      audioRef.current?.pause();
    },
    [],
  );

  /**
   * MediaRecorder-webm часто не содержит длительность (audio.duration === Infinity).
   * Определяем её трюком с перемоткой в конец и возвращаемся в начало.
   */
  const handleLoadedMetadata = () => {
    const audio = audioRef.current;
    if (!audio) return;
    if (Number.isFinite(audio.duration) && audio.duration > 0) {
      setDuration(audio.duration);
      return;
    }
    const onTimeUpdate = () => {
      if (Number.isFinite(audio.duration) && audio.duration > 0) {
        setDuration(audio.duration);
      }
      audio.currentTime = 0;
      setCurrent(0);
    };
    audio.addEventListener('timeupdate', onTimeUpdate, { once: true });
    try {
      audio.currentTime = 1e101;
    } catch {
      /* останемся с --:-- */
    }
  };

  const handleTimeUpdate = () => {
    const audio = audioRef.current;
    if (!audio) return;
    if (Number.isFinite(audio.duration) && audio.duration > 0) {
      setCurrent(audio.currentTime);
    }
  };

  const handleEnded = () => {
    setPlaying(false);
    setCurrent(0);
    const audio = audioRef.current;
    if (audio) audio.currentTime = 0;
  };

  const togglePlay = () => {
    const audio = audioRef.current;
    if (!audio) return;

    if (playing) {
      audio.pause();
      return;
    }

    // Одновременно играет только один плеер в переписке
    document.querySelectorAll<HTMLAudioElement>('audio[data-povod-player]').forEach((other) => {
      if (other !== audio) other.pause();
    });

    void audio
      .play()
      .then(() => setPlaying(true))
      .catch(() => setPlaying(false));
  };

  const seekTo = (ratio: number) => {
    const audio = audioRef.current;
    if (!audio || finiteDuration <= 0) return;
    const clamped = Math.min(1, Math.max(0, ratio));
    audio.currentTime = clamped * finiteDuration;
    setCurrent(clamped * finiteDuration);
  };

  const handleSeek = (event: MouseEvent<HTMLDivElement>) => {
    const rect = event.currentTarget.getBoundingClientRect();
    if (rect.width <= 0) return;
    seekTo((event.clientX - rect.left) / rect.width);
  };

  return (
    <div className={cx('audio-player', 'msg__audio', playing && 'is-playing', className)}>
      <audio
        ref={audioRef}
        data-povod-player
        src={src}
        preload="metadata"
        onLoadedMetadata={handleLoadedMetadata}
        onDurationChange={() => {
          const audio = audioRef.current;
          if (audio && Number.isFinite(audio.duration) && audio.duration > 0) setDuration(audio.duration);
        }}
        onTimeUpdate={handleTimeUpdate}
        onPlay={() => setPlaying(true)}
        onPause={() => setPlaying(false)}
        onEnded={handleEnded}
      />

      <button
        type="button"
        className="audio-player__play"
        onClick={togglePlay}
        aria-label={playing ? 'Пауза' : 'Воспроизвести аудио'}
        title={playing ? 'Пауза' : 'Воспроизвести'}
      >
        {playing ? <Pause size={16} fill="currentColor" /> : <Play size={16} fill="currentColor" />}
      </button>

      <div
        className="audio-player__bars"
        role="slider"
        tabIndex={0}
        aria-label="Позиция воспроизведения"
        aria-valuemin={0}
        aria-valuemax={Math.round(finiteDuration)}
        aria-valuenow={Math.round(current)}
        aria-valuetext={`${formatClock(current)} из ${finiteDuration > 0 ? formatClock(finiteDuration) : 'неизвестно'}`}
        onClick={handleSeek}
        onKeyDown={(event) => {
          if (finiteDuration <= 0) return;
          let handled = true;
          if (event.key === 'ArrowRight' || event.key === 'ArrowUp') seekTo((current + 5) / finiteDuration);
          else if (event.key === 'ArrowLeft' || event.key === 'ArrowDown') seekTo((current - 5) / finiteDuration);
          else if (event.key === 'Home') seekTo(0);
          else if (event.key === 'End') seekTo(0.999);
          else handled = false;
          if (handled) event.preventDefault();
        }}
      >
        {heights.map((height, index) => (
          <span
            key={index}
            className={cx('audio-player__bar', index < playedBars && 'is-played')}
            style={{ height: `${height}%` }}
          />
        ))}
      </div>

      <span className="audio-player__time" aria-hidden="true">
        {formatClock(current)} / {finiteDuration > 0 ? formatClock(finiteDuration) : '--:--'}
      </span>
    </div>
  );
}
