import React, { useState } from 'react';
import {
  ChevronDown,
  ChevronUp,
  ExternalLink,
  Music2,
  Shuffle,
  SkipBack,
  SkipForward,
  Upload,
  X,
} from 'lucide-react';
import type { ActivePlaybackState } from './modules/MusicView';
import {
  buildYouTubeEmbedUrl,
  buildYouTubeMusicUrl,
  buildYouTubePlaylistEmbedUrl,
  buildYouTubeThumbnailUrl,
} from '../lib/youtube';
import { formatFileSize, isSafeAudioUrl } from '../lib/audioUpload';

interface NowPlayingDockProps {
  playback: ActivePlaybackState;
  onChangeTrack: (nextIndex: number) => void;
  onToggleShuffle: () => void;
  onClose: () => void;
}

export const NowPlayingDock: React.FC<NowPlayingDockProps> = ({
  playback,
  onChangeTrack,
  onToggleShuffle,
  onClose,
}) => {
  const [expanded, setExpanded] = useState(true);
  const track = playback.tracks[playback.trackIndex];
  const extListId = playback.externalPlaylistId;
  if (!track && !extListId) return null;

  const isAudioFile = Boolean(
    track &&
      (track.sourceType === 'upload' ||
        track.sourceType === 'local_temp' ||
        (track.audioUrl && !track.youtubeId))
  );
  const safeAudioSrc =
    isAudioFile && isSafeAudioUrl(track?.audioUrl) ? track?.audioUrl : undefined;

  const handlePrev = () => {
    const len = playback.tracks.length;
    if (len <= 1) return;
    const prevIdx = (playback.trackIndex - 1 + len) % len;
    onChangeTrack(prevIdx);
  };

  const handleNext = () => {
    const len = playback.tracks.length;
    if (len <= 1) return;
    if (playback.shuffle) {
      let nextIdx = Math.floor(Math.random() * len);
      if (nextIdx === playback.trackIndex) nextIdx = (nextIdx + 1) % len;
      onChangeTrack(nextIdx);
      return;
    }
    onChangeTrack((playback.trackIndex + 1) % len);
  };

  const embedUrl = !isAudioFile
    ? extListId
      ? buildYouTubePlaylistEmbedUrl(extListId, true)
      : track?.youtubeId
      ? buildYouTubeEmbedUrl(track.youtubeId, true)
      : ''
    : '';
  const displayTitle = track ? track.title : playback.playlistTitle;
  const displaySubtitle = isAudioFile
    ? `${track?.artist || 'Audio Upload'}${
        track?.sourceType === 'local_temp'
          ? ' · Lokal perangkat ini'
          : track?.fileSizeBytes
          ? ` · ${formatFileSize(track.fileSizeBytes)}`
          : ' · File Upload'
      }`
    : track
    ? `${track.artist} · ${playback.playlistTitle}`
    : 'Playlist YouTube Music';

  const externalLink = isAudioFile
    ? track?.audioUrl && track.audioUrl.startsWith('https://')
      ? track.audioUrl
      : undefined
    : extListId
    ? `https://music.youtube.com/playlist?list=${extListId}`
    : track?.youtubeId
    ? buildYouTubeMusicUrl(track.youtubeId)
    : undefined;

  return (
    <div
      className="fixed bottom-16 inset-x-0 z-30 flex justify-center px-2 sm:px-4 pointer-events-none"
      aria-label="Pemutar Musik Kampus"
    >
      <div className="w-full max-w-3xl bg-[#0B172A]/95 backdrop-blur-md text-white rounded-t-xl border border-b-0 border-white/15 shadow-2xl overflow-hidden pointer-events-auto">
        {/* Embedded YouTube Player (kept mounted even when minimized so music doesn't cut off) */}
        {!isAudioFile && (
          <div
            className={`bg-black transition-all duration-200 overflow-hidden ${
              expanded ? 'h-[190px] sm:h-[220px]' : 'h-0'
            }`}
          >
            {embedUrl && (
              <iframe
                key={extListId || track?.youtubeId}
                src={embedUrl}
                title={displayTitle}
                allow="accelerometer; autoplay; clipboard-write; encrypted-media; gyroscope; picture-in-picture"
                allowFullScreen
                className="w-full h-full border-0"
              />
            )}
          </div>
        )}

        {/* Native Audio Player for uploaded / local audio files */}
        {isAudioFile && safeAudioSrc && (
          <div className="px-3 pt-2.5 pb-1 bg-[#081224]/90 border-b border-white/10">
            <audio
              key={track?.id || safeAudioSrc}
              src={safeAudioSrc}
              controls
              autoPlay
              onEnded={handleNext}
              className="w-full h-9"
              preload="metadata"
            />
          </div>
        )}

        {/* Mini Control Bar */}
        <div className="px-3 py-2 flex items-center gap-2.5 sm:gap-3">
          {track?.youtubeId ? (
            <img
              src={buildYouTubeThumbnailUrl(track.youtubeId)}
              alt={displayTitle}
              className="w-10 h-10 rounded-md object-cover shrink-0 bg-slate-800"
            />
          ) : isAudioFile ? (
            <div className="w-10 h-10 rounded-md bg-emerald-700 flex items-center justify-center shrink-0">
              {track?.sourceType === 'local_temp' ? (
                <Upload className="w-4 h-4 text-white" />
              ) : (
                <Music2 className="w-4 h-4 text-white" />
              )}
            </div>
          ) : (
            <div className="w-10 h-10 rounded-md bg-red-700 flex items-center justify-center text-xs font-bold shrink-0">
              YT
            </div>
          )}

          <div className="min-w-0 flex-1">
            <p className="text-xs font-bold text-white truncate">{displayTitle}</p>
            <p className="text-[11px] text-slate-300 truncate">{displaySubtitle}</p>
          </div>

          <div className="flex items-center gap-1 shrink-0">
            <button
              type="button"
              onClick={onToggleShuffle}
              title="Acak"
              aria-label="Acak lagu"
              className={`p-1.5 rounded-md transition-colors ${
                playback.shuffle
                  ? 'text-[#D4B04C] bg-white/10'
                  : 'text-slate-300 hover:bg-white/10'
              }`}
            >
              <Shuffle className="w-3.5 h-3.5" />
            </button>
            <button
              type="button"
              onClick={handlePrev}
              disabled={playback.tracks.length <= 1}
              title="Sebelumnya"
              aria-label="Lagu sebelumnya"
              className="p-1.5 rounded-md text-slate-200 hover:bg-white/10 disabled:opacity-40"
            >
              <SkipBack className="w-4 h-4" />
            </button>
            <button
              type="button"
              onClick={handleNext}
              disabled={playback.tracks.length <= 1}
              title="Berikutnya"
              aria-label="Lagu berikutnya"
              className="p-1.5 rounded-md text-slate-200 hover:bg-white/10 disabled:opacity-40"
            >
              <SkipForward className="w-4 h-4" />
            </button>
            {externalLink && (
              <a
                href={externalLink}
                target="_blank"
                rel="noopener noreferrer"
                title={isAudioFile ? 'Buka file audio' : 'Buka di YouTube Music'}
                aria-label={isAudioFile ? 'Buka file audio' : 'Buka di YouTube Music'}
                className="hidden sm:inline-flex p-1.5 rounded-md text-slate-300 hover:text-red-400 hover:bg-white/10"
              >
                <ExternalLink className="w-3.5 h-3.5" />
              </a>
            )}
            {!isAudioFile && (
              <button
                type="button"
                onClick={() => setExpanded((v) => !v)}
                title={expanded ? 'Kecilkan video' : 'Tampilkan video'}
                aria-label={expanded ? 'Kecilkan video' : 'Tampilkan video'}
                className="p-1.5 rounded-md text-slate-200 hover:bg-white/10"
              >
                {expanded ? <ChevronDown className="w-4 h-4" /> : <ChevronUp className="w-4 h-4" />}
              </button>
            )}
            <button
              type="button"
              onClick={onClose}
              title="Tutup pemutar"
              aria-label="Tutup pemutar"
              className="p-1.5 rounded-md text-slate-400 hover:text-white hover:bg-white/10"
            >
              <X className="w-4 h-4" />
            </button>
          </div>
        </div>
      </div>
    </div>
  );
};
