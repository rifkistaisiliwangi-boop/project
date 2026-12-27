import React, { useMemo, useRef, useState } from 'react';
import {
  addDoc,
  collection,
  deleteDoc,
  doc,
  serverTimestamp,
  setDoc,
  updateDoc,
} from 'firebase/firestore';
import {
  ExternalLink,
  FileAudio,
  Heart,
  ListMusic,
  Music2,
  Pause,
  Play,
  Plus,
  Search,
  Shuffle,
  Sparkles,
  Trash2,
  Upload,
  Users,
  X,
} from 'lucide-react';
import { db, handleFirestoreError, OperationType } from '../../lib/firebase';
import {
  MUSIC_CATEGORIES,
  MUSIC_COVER_COLORS,
  type MusicPlaylistItem,
  type MusicTrackItem,
  type UserProfile,
  type UserRole,
} from '../../types/campus';
import {
  buildYouTubeMusicSearchUrl,
  buildYouTubeMusicUrl,
  buildYouTubeSearchUrl,
  buildYouTubeThumbnailUrl,
  extractYouTubeId,
  extractYouTubePlaylistId,
  fetchYouTubeOEmbed,
} from '../../lib/youtube';
import {
  formatFileSize,
  getAudioUploadErrorMessage,
  guessTitleFromFilename,
  isSafeAudioUrl,
  uploadAudioToFirebaseStorage,
  validateAudioFile,
} from '../../lib/audioUpload';

export const PAI_B_FAVORITES_ID = 'favorit_pai_b';

const QUICK_MOOD_SEARCHES = [
  'Sholawat Jibril',
  'Maher Zain',
  'Nasyid Akustik',
  'Murottal Merdu',
  'Lo-Fi Belajar',
  'Pop Indonesia Santai',
];

export interface ActivePlaybackState {
  playlistId: string;
  playlistTitle: string;
  trackIndex: number;
  tracks: MusicTrackItem[];
  shuffle: boolean;
  externalPlaylistId?: string;
}

interface MusicViewProps {
  profile: UserProfile;
  effectiveRole: UserRole;
  playlists: MusicPlaylistItem[];
  playback: ActivePlaybackState | null;
  onStartPlayback: (state: ActivePlaybackState) => void;
  onStopPlayback: () => void;
  onReload: () => void;
}

export const MusicView: React.FC<MusicViewProps> = ({
  profile,
  effectiveRole,
  playlists,
  playback,
  onStartPlayback,
  onStopPlayback,
  onReload,
}) => {
  const isAdmin = effectiveRole === 'SUPER_ADMIN' || effectiveRole === 'ADMIN';

  const [section, setSection] = useState<'semua' | 'favorit_paib' | 'playlist'>('semua');
  const [filterTab, setFilterTab] = useState<'semua' | 'saya' | 'disukai' | 'kolaborasi'>('semua');
  const [categoryFilter, setCategoryFilter] = useState<string>('semua');
  const [searchQuery, setSearchQuery] = useState('');
  const [selectedPlaylistId, setSelectedPlaylistId] = useState<string | null>(null);

  // Quick Play ANY music from YouTube / YouTube Music or local audio file
  const [quickInput, setQuickInput] = useState('');
  const [quickBusy, setQuickBusy] = useState(false);
  const [quickLocalFile, setQuickLocalFile] = useState<File | null>(null);
  const quickFileInputRef = useRef<HTMLInputElement | null>(null);

  // Dedicated Lagu Favorit Mahasiswa PAI-B add form
  const [favMode, setFavMode] = useState<'youtube' | 'upload'>('youtube');
  const [favUrl, setFavUrl] = useState('');
  const [favTitle, setFavTitle] = useState('');
  const [favArtist, setFavArtist] = useState('');
  const [favFile, setFavFile] = useState<File | null>(null);
  const [favProgress, setFavProgress] = useState<number | null>(null);
  const [favFetching, setFavFetching] = useState(false);
  const [favSaving, setFavSaving] = useState(false);
  const favFileInputRef = useRef<HTMLInputElement | null>(null);

  // Create playlist panel
  const [showCreateForm, setShowCreateForm] = useState(false);
  const [newTitle, setNewTitle] = useState('');
  const [newDesc, setNewDesc] = useState('');
  const [newCategory, setNewCategory] = useState(MUSIC_CATEGORIES[0]);
  const [newColor, setNewColor] = useState(MUSIC_COVER_COLORS[0].id);
  const [newCollab, setNewCollab] = useState(true);
  const [savingPlaylist, setSavingPlaylist] = useState(false);

  // Add track to selected playlist form
  const [trackMode, setTrackMode] = useState<'youtube' | 'upload'>('youtube');
  const [trackUrl, setTrackUrl] = useState('');
  const [trackTitle, setTrackTitle] = useState('');
  const [trackArtist, setTrackArtist] = useState('');
  const [trackFile, setTrackFile] = useState<File | null>(null);
  const [trackProgress, setTrackProgress] = useState<number | null>(null);
  const [fetchingMeta, setFetchingMeta] = useState(false);
  const [savingTrack, setSavingTrack] = useState(false);
  const trackFileInputRef = useRef<HTMLInputElement | null>(null);

  const [feedback, setFeedback] = useState('');
  const [errorMsg, setErrorMsg] = useState('');

  const paiBFavorites = useMemo(
    () => playlists.find((p) => p.id === PAI_B_FAVORITES_ID) ?? null,
    [playlists]
  );

  const regularPlaylists = useMemo(
    () => playlists.filter((p) => p.id !== PAI_B_FAVORITES_ID),
    [playlists]
  );

  const filteredPlaylists = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return regularPlaylists
      .filter((pl) => {
        if (filterTab === 'saya') return pl.ownerUid === profile.uid;
        if (filterTab === 'disukai') return pl.likedByUids?.includes(profile.uid);
        if (filterTab === 'kolaborasi') return pl.isCollaborative;
        return true;
      })
      .filter((pl) => (categoryFilter === 'semua' ? true : pl.category === categoryFilter))
      .filter((pl) => {
        if (!q) return true;
        if (pl.title.toLowerCase().includes(q)) return true;
        if (pl.ownerName.toLowerCase().includes(q)) return true;
        if (pl.category.toLowerCase().includes(q)) return true;
        if ((pl.description ?? '').toLowerCase().includes(q)) return true;
        return (pl.tracks ?? []).some(
          (t) =>
            t.title.toLowerCase().includes(q) ||
            t.artist.toLowerCase().includes(q)
        );
      })
      .sort((a, b) => (b.likedByUids?.length ?? 0) - (a.likedByUids?.length ?? 0));
  }, [regularPlaylists, filterTab, categoryFilter, searchQuery, profile.uid]);

  const selectedPlaylist = useMemo(
    () => playlists.find((p) => p.id === selectedPlaylistId) ?? null,
    [playlists, selectedPlaylistId]
  );

  const quickVideoId = useMemo(() => extractYouTubeId(quickInput), [quickInput]);
  const quickListId = useMemo(() => extractYouTubePlaylistId(quickInput), [quickInput]);
  const favPreviewId = useMemo(() => extractYouTubeId(favUrl), [favUrl]);
  const previewYouTubeId = useMemo(() => extractYouTubeId(trackUrl), [trackUrl]);

  const currentTrack =
    playback && playback.tracks[playback.trackIndex]
      ? playback.tracks[playback.trackIndex]
      : null;

  const ensureAndAppendPaiBFavorite = async (newTrack: MusicTrackItem) => {
    const ref = doc(db, 'music_playlists', PAI_B_FAVORITES_ID);
    if (!paiBFavorites) {
      await setDoc(ref, {
        title: 'Lagu Favorit Mahasiswa PAI-B',
        description:
          'Kumpulan lagu favorit pilihan seluruh mahasiswa PAI-B STAI Siliwangi Bandung. Semua mahasiswa bebas menambahkan lagu favoritnya di sini!',
        coverColor: '#0F2342',
        category: 'Pop Indonesia',
        ownerUid: profile.uid,
        ownerName: 'Mahasiswa PAI-B',
        ownerNim: profile.nim || '',
        tracks: [newTrack],
        isCollaborative: true,
        likedByUids: [profile.uid],
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
    } else {
      const nextTracks = [...(paiBFavorites.tracks ?? []), newTrack].slice(0, 50);
      await updateDoc(ref, {
        tracks: nextTracks,
        updatedAt: serverTimestamp(),
      });
    }
  };

  // Putar Musik Apa Saja (langsung putar link lagu/playlist YouTube atau buka pencarian YouTube Music)
  const handleQuickPlaySubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    const raw = quickInput.trim();
    if (!raw) return;
    setErrorMsg('');
    setFeedback('');

    const ytId = extractYouTubeId(raw);
    const listId = extractYouTubePlaylistId(raw);

    if (ytId) {
      setQuickBusy(true);
      try {
        const meta = await fetchYouTubeOEmbed(ytId);
        const track: MusicTrackItem = {
          id: `quick_${Date.now()}`,
          title: meta?.title || 'Lagu YouTube Music',
          artist: (meta?.author || 'YouTube Music').replace(/\s*-\s*Topic$/i, ''),
          youtubeId: ytId,
          youtubeUrl: buildYouTubeMusicUrl(ytId),
          addedByUid: profile.uid,
          addedByName: profile.fullName,
          addedAtIso: new Date().toISOString().slice(0, 10),
        };
        onStartPlayback({
          playlistId: 'quick_play',
          playlistTitle: 'Putar Langsung · YouTube Music',
          trackIndex: 0,
          tracks: [track],
          shuffle: false,
        });
        setFeedback(`Sedang memutar: "${track.title}"`);
      } finally {
        setQuickBusy(false);
      }
      return;
    }

    if (listId) {
      onStartPlayback({
        playlistId: `yt_list_${listId}`,
        playlistTitle: 'Playlist YouTube Music',
        trackIndex: 0,
        tracks: [],
        shuffle: false,
        externalPlaylistId: listId,
      });
      setFeedback('Sedang memutar playlist langsung dari YouTube Music.');
      return;
    }

    // Jika mengetik judul lagu / artis (bukan URL), arahkan pencarian langsung ke YouTube Music
    setFeedback(
      `Mencari "${raw}" — silakan pilih lagunya di YouTube Music, atau salin link lagunya lalu tempel di sini untuk diputar langsung di aplikasi.`
    );
    window.open(buildYouTubeMusicSearchUrl(raw), '_blank', 'noopener,noreferrer');
  };

  // Upload & langsung putar file musik dari perangkat (MP3/M4A/WAV/OGG/AAC)
  const handleQuickLocalFileChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    setErrorMsg('');
    setFeedback('');

    const validationErr = validateAudioFile(file);
    if (validationErr) {
      setErrorMsg(validationErr);
      return;
    }

    const blobUrl = URL.createObjectURL(file);
    const title = guessTitleFromFilename(file.name);
    const track: MusicTrackItem = {
      id: `local_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
      title,
      artist: 'File Perangkat Anda',
      sourceType: 'local_temp',
      audioUrl: blobUrl,
      fileName: file.name,
      fileSizeBytes: file.size,
      addedByUid: profile.uid,
      addedByName: profile.fullName,
      addedAtIso: new Date().toISOString().slice(0, 10),
    };
    setQuickLocalFile(file);
    onStartPlayback({
      playlistId: 'quick_play',
      playlistTitle: 'File Musik Anda · Lokal',
      trackIndex: 0,
      tracks: [track],
      shuffle: false,
    });
    setFeedback(`Sedang memutar file lokal: "${title}" (${formatFileSize(file.size)}). Klik "Simpan ke Favorit PAI-B" jika ingin membagikannya ke kelas.`);
  };

  const handleSaveCurrentQuickToPaiB = async () => {
    if (!currentTrack) return;
    setErrorMsg('');
    setFeedback('');
    if ((paiBFavorites?.tracks?.length ?? 0) >= 50) {
      setErrorMsg('Daftar Lagu Favorit Mahasiswa PAI-B sudah penuh (50 lagu).');
      return;
    }

    if (currentTrack.sourceType === 'local_temp') {
      if (!quickLocalFile) {
        setErrorMsg('Pilih ulang file musik melalui tab "Upload File Musik" di bagian Lagu Favorit PAI-B untuk membagikannya ke semua mahasiswa.');
        return;
      }
      setQuickBusy(true);
      try {
        const cloudUrl = await uploadAudioToFirebaseStorage(
          quickLocalFile,
          profile.uid,
          (pct) => setFeedback(`Mengunggah "${currentTrack.title}" ke Favorit PAI-B... ${pct}%`)
        );
        const uploadedTrack: MusicTrackItem = {
          id: `fav_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
          title: currentTrack.title,
          artist: profile.fullName,
          sourceType: 'upload',
          audioUrl: cloudUrl,
          fileName: quickLocalFile.name,
          fileSizeBytes: quickLocalFile.size,
          addedByUid: profile.uid,
          addedByName: profile.fullName,
          addedAtIso: new Date().toISOString().slice(0, 10),
        };
        await ensureAndAppendPaiBFavorite(uploadedTrack);
        setQuickLocalFile(null);
        setFeedback(`"${uploadedTrack.title}" berhasil diunggah dan dibagikan ke Lagu Favorit Mahasiswa PAI-B!`);
        onReload();
      } catch (err) {
        setErrorMsg(getAudioUploadErrorMessage(err));
      } finally {
        setQuickBusy(false);
      }
      return;
    }

    if (
      paiBFavorites?.tracks?.some(
        (t) =>
          (currentTrack.youtubeId && t.youtubeId === currentTrack.youtubeId) ||
          (currentTrack.audioUrl && t.audioUrl === currentTrack.audioUrl)
      )
    ) {
      setFeedback(`"${currentTrack.title}" sudah ada di Lagu Favorit Mahasiswa PAI-B.`);
      return;
    }
    try {
      await ensureAndAppendPaiBFavorite({
        ...currentTrack,
        id: `fav_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
        addedByUid: profile.uid,
        addedByName: profile.fullName,
        addedAtIso: new Date().toISOString().slice(0, 10),
      });
      setFeedback(`"${currentTrack.title}" berhasil ditambahkan ke Lagu Favorit Mahasiswa PAI-B!`);
      onReload();
    } catch (err) {
      handleFirestoreError(err, OperationType.WRITE, `music_playlists/${PAI_B_FAVORITES_ID}`);
    }
  };

  const handleSelectFavFile = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    setErrorMsg('');
    const err = validateAudioFile(file);
    if (err) {
      setErrorMsg(err);
      setFavFile(null);
      return;
    }
    setFavFile(file);
    if (!favTitle.trim()) setFavTitle(guessTitleFromFilename(file.name));
  };

  const handleAddPaiBFavorite = async (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMsg('');
    setFeedback('');
    if ((paiBFavorites?.tracks?.length ?? 0) >= 50) {
      setErrorMsg('Batas maksimal 50 lagu di Lagu Favorit Mahasiswa PAI-B telah tercapai.');
      return;
    }

    if (favMode === 'upload') {
      if (!favFile) {
        setErrorMsg('Pilih file musik (MP3, M4A, WAV, OGG, AAC, maks. 15 MB) terlebih dahulu.');
        return;
      }
      setFavSaving(true);
      setFavProgress(0);
      try {
        let cloudUrl: string;
        try {
          cloudUrl = await uploadAudioToFirebaseStorage(favFile, profile.uid, setFavProgress);
        } catch (uploadErr) {
          const blobUrl = URL.createObjectURL(favFile);
          const localTitle = (favTitle.trim() || guessTitleFromFilename(favFile.name)).slice(0, 120);
          onStartPlayback({
            playlistId: 'quick_play',
            playlistTitle: 'File Musik Anda · Lokal',
            trackIndex: 0,
            tracks: [
              {
                id: `local_${Date.now()}`,
                title: localTitle,
                artist: (favArtist.trim() || profile.fullName).slice(0, 80),
                sourceType: 'local_temp',
                audioUrl: blobUrl,
                fileName: favFile.name,
                fileSizeBytes: favFile.size,
                addedByUid: profile.uid,
                addedByName: profile.fullName,
                addedAtIso: new Date().toISOString().slice(0, 10),
              },
            ],
            shuffle: false,
          });
          setErrorMsg(getAudioUploadErrorMessage(uploadErr));
          return;
        }

        const newTrack: MusicTrackItem = {
          id: `fav_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
          title: (favTitle.trim() || guessTitleFromFilename(favFile.name)).slice(0, 120),
          artist: (favArtist.trim() || profile.fullName).slice(0, 80),
          sourceType: 'upload',
          audioUrl: cloudUrl,
          fileName: favFile.name,
          fileSizeBytes: favFile.size,
          addedByUid: profile.uid,
          addedByName: profile.fullName,
          addedAtIso: new Date().toISOString().slice(0, 10),
        };
        await ensureAndAppendPaiBFavorite(newTrack);
        setFavFile(null);
        setFavTitle('');
        setFavArtist('');
        setFeedback(`"${newTrack.title}" berhasil diunggah ke Lagu Favorit Mahasiswa PAI-B!`);
        onReload();
      } catch (err) {
        handleFirestoreError(err, OperationType.WRITE, `music_playlists/${PAI_B_FAVORITES_ID}`);
      } finally {
        setFavSaving(false);
        setFavProgress(null);
      }
      return;
    }

    const ytId = extractYouTubeId(favUrl);
    if (!ytId) {
      setErrorMsg('Tempel link lagu YouTube / YouTube Music yang valid terlebih dahulu.');
      return;
    }
    setFavSaving(true);
    try {
      const newTrack: MusicTrackItem = {
        id: `fav_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
        title: (favTitle.trim() || 'Lagu Favorit PAI-B').slice(0, 120),
        artist: (favArtist.trim() || 'Artis YouTube Music').slice(0, 80),
        sourceType: 'youtube',
        youtubeId: ytId,
        youtubeUrl: buildYouTubeMusicUrl(ytId),
        addedByUid: profile.uid,
        addedByName: profile.fullName,
        addedAtIso: new Date().toISOString().slice(0, 10),
      };
      await ensureAndAppendPaiBFavorite(newTrack);
      setFavUrl('');
      setFavTitle('');
      setFavArtist('');
      setFeedback(`"${newTrack.title}" ditambahkan ke Lagu Favorit Mahasiswa PAI-B!`);
      onReload();
    } catch (err) {
      handleFirestoreError(err, OperationType.WRITE, `music_playlists/${PAI_B_FAVORITES_ID}`);
    } finally {
      setFavSaving(false);
    }
  };

  const handleAutoFillFav = async (rawUrl: string) => {
    const id = extractYouTubeId(rawUrl);
    if (!id) return;
    setFavFetching(true);
    try {
      const meta = await fetchYouTubeOEmbed(id);
      if (meta?.title && !favTitle.trim()) setFavTitle(meta.title);
      if (meta?.author && !favArtist.trim()) {
        setFavArtist(meta.author.replace(/\s*-\s*Topic$/i, ''));
      }
    } finally {
      setFavFetching(false);
    }
  };

  const handleCreatePlaylist = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!newTitle.trim()) return;
    setSavingPlaylist(true);
    setErrorMsg('');
    setFeedback('');
    try {
      const ref = await addDoc(collection(db, 'music_playlists'), {
        title: newTitle.trim().slice(0, 120),
        description: newDesc.trim().slice(0, 400),
        coverColor: newColor,
        category: newCategory,
        ownerUid: profile.uid,
        ownerName: profile.fullName,
        ownerNim: profile.nim || '',
        tracks: [],
        isCollaborative: newCollab,
        likedByUids: [profile.uid],
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
      setNewTitle('');
      setNewDesc('');
      setShowCreateForm(false);
      setSelectedPlaylistId(ref.id);
      setSection('playlist');
      setFeedback('Playlist baru berhasil dibuat dan langsung terlihat oleh seluruh mahasiswa.');
      onReload();
    } catch (err) {
      handleFirestoreError(err, OperationType.CREATE, 'music_playlists');
    } finally {
      setSavingPlaylist(false);
    }
  };

  const handleToggleLike = async (pl: MusicPlaylistItem) => {
    try {
      const liked = pl.likedByUids?.includes(profile.uid);
      const nextLikes = liked
        ? pl.likedByUids.filter((u) => u !== profile.uid)
        : [...(pl.likedByUids ?? []), profile.uid];
      await updateDoc(doc(db, 'music_playlists', pl.id), {
        likedByUids: nextLikes,
        updatedAt: serverTimestamp(),
      });
      onReload();
    } catch (err) {
      handleFirestoreError(err, OperationType.UPDATE, `music_playlists/${pl.id}`);
    }
  };

  const handleToggleCollaborative = async (pl: MusicPlaylistItem) => {
    try {
      await updateDoc(doc(db, 'music_playlists', pl.id), {
        isCollaborative: !pl.isCollaborative,
        updatedAt: serverTimestamp(),
      });
      setFeedback(
        !pl.isCollaborative
          ? 'Mode Kolaborasi aktif — mahasiswa lain sekarang bisa menambahkan lagu ke playlist ini.'
          : 'Mode Kolaborasi dimatikan — hanya pembuat & admin yang dapat menambah lagu.'
      );
      onReload();
    } catch (err) {
      handleFirestoreError(err, OperationType.UPDATE, `music_playlists/${pl.id}`);
    }
  };

  const handleDeletePlaylist = async (pl: MusicPlaylistItem) => {
    try {
      await deleteDoc(doc(db, 'music_playlists', pl.id));
      if (selectedPlaylistId === pl.id) setSelectedPlaylistId(null);
      if (playback?.playlistId === pl.id) onStopPlayback();
      setFeedback(`Playlist "${pl.title}" dihapus.`);
      onReload();
    } catch (err) {
      handleFirestoreError(err, OperationType.DELETE, `music_playlists/${pl.id}`);
    }
  };

  const handleAutoFillTrack = async (rawUrl: string) => {
    const id = extractYouTubeId(rawUrl);
    if (!id) return;
    setFetchingMeta(true);
    try {
      const meta = await fetchYouTubeOEmbed(id);
      if (meta?.title && !trackTitle.trim()) setTrackTitle(meta.title);
      if (meta?.author && !trackArtist.trim()) {
        setTrackArtist(meta.author.replace(/\s*-\s*Topic$/i, ''));
      }
    } finally {
      setFetchingMeta(false);
    }
  };

  const handleSelectTrackFile = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    setErrorMsg('');
    const err = validateAudioFile(file);
    if (err) {
      setErrorMsg(err);
      setTrackFile(null);
      return;
    }
    setTrackFile(file);
    if (!trackTitle.trim()) setTrackTitle(guessTitleFromFilename(file.name));
  };

  const handleAddTrack = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!selectedPlaylist) return;
    setErrorMsg('');
    setFeedback('');
    if ((selectedPlaylist.tracks?.length ?? 0) >= 50) {
      setErrorMsg('Batas maksimal 50 lagu per playlist tercapai.');
      return;
    }

    if (trackMode === 'upload') {
      if (!trackFile) {
        setErrorMsg('Pilih file musik (MP3, M4A, WAV, OGG, AAC, maks. 15 MB) terlebih dahulu.');
        return;
      }
      setSavingTrack(true);
      setTrackProgress(0);
      try {
        let cloudUrl: string;
        try {
          cloudUrl = await uploadAudioToFirebaseStorage(trackFile, profile.uid, setTrackProgress);
        } catch (uploadErr) {
          const blobUrl = URL.createObjectURL(trackFile);
          const localTitle = (trackTitle.trim() || guessTitleFromFilename(trackFile.name)).slice(0, 120);
          onStartPlayback({
            playlistId: 'quick_play',
            playlistTitle: 'File Musik Anda · Lokal',
            trackIndex: 0,
            tracks: [
              {
                id: `local_${Date.now()}`,
                title: localTitle,
                artist: (trackArtist.trim() || profile.fullName).slice(0, 80),
                sourceType: 'local_temp',
                audioUrl: blobUrl,
                fileName: trackFile.name,
                fileSizeBytes: trackFile.size,
                addedByUid: profile.uid,
                addedByName: profile.fullName,
                addedAtIso: new Date().toISOString().slice(0, 10),
              },
            ],
            shuffle: false,
          });
          setErrorMsg(getAudioUploadErrorMessage(uploadErr));
          return;
        }

        const newTrack: MusicTrackItem = {
          id: `trk_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
          title: (trackTitle.trim() || guessTitleFromFilename(trackFile.name)).slice(0, 120),
          artist: (trackArtist.trim() || profile.fullName).slice(0, 80),
          sourceType: 'upload',
          audioUrl: cloudUrl,
          fileName: trackFile.name,
          fileSizeBytes: trackFile.size,
          addedByUid: profile.uid,
          addedByName: profile.fullName,
          addedAtIso: new Date().toISOString().slice(0, 10),
        };
        const nextTracks = [...(selectedPlaylist.tracks ?? []), newTrack];
        await updateDoc(doc(db, 'music_playlists', selectedPlaylist.id), {
          tracks: nextTracks,
          updatedAt: serverTimestamp(),
        });
        setTrackFile(null);
        setTrackTitle('');
        setTrackArtist('');
        setFeedback(`File musik "${newTrack.title}" berhasil diunggah ke playlist "${selectedPlaylist.title}".`);
        onReload();
      } catch (err) {
        handleFirestoreError(err, OperationType.UPDATE, `music_playlists/${selectedPlaylist.id}`);
      } finally {
        setSavingTrack(false);
        setTrackProgress(null);
      }
      return;
    }

    const ytId = extractYouTubeId(trackUrl);
    if (!ytId) {
      setErrorMsg('Tempel link YouTube atau YouTube Music yang valid (contoh: https://music.youtube.com/watch?v=...).');
      return;
    }

    const finalTitle = trackTitle.trim() || 'Lagu YouTube Music';
    const finalArtist = trackArtist.trim() || 'Artis YouTube Music';

    setSavingTrack(true);
    try {
      const newTrack: MusicTrackItem = {
        id: `trk_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
        title: finalTitle.slice(0, 120),
        artist: finalArtist.slice(0, 80),
        sourceType: 'youtube',
        youtubeId: ytId,
        youtubeUrl: buildYouTubeMusicUrl(ytId),
        addedByUid: profile.uid,
        addedByName: profile.fullName,
        addedAtIso: new Date().toISOString().slice(0, 10),
      };
      const nextTracks = [...(selectedPlaylist.tracks ?? []), newTrack];
      await updateDoc(doc(db, 'music_playlists', selectedPlaylist.id), {
        tracks: nextTracks,
        updatedAt: serverTimestamp(),
      });
      setTrackUrl('');
      setTrackTitle('');
      setTrackArtist('');
      setFeedback(`Lagu "${newTrack.title}" ditambahkan ke playlist "${selectedPlaylist.title}".`);
      onReload();
    } catch (err) {
      handleFirestoreError(err, OperationType.UPDATE, `music_playlists/${selectedPlaylist.id}`);
    } finally {
      setSavingTrack(false);
    }
  };

  const handleRemoveTrack = async (pl: MusicPlaylistItem, trackId: string) => {
    try {
      const nextTracks = (pl.tracks ?? []).filter((t) => t.id !== trackId);
      await updateDoc(doc(db, 'music_playlists', pl.id), {
        tracks: nextTracks,
        updatedAt: serverTimestamp(),
      });
      onReload();
    } catch (err) {
      handleFirestoreError(err, OperationType.UPDATE, `music_playlists/${pl.id}`);
    }
  };

  const startPlay = (pl: MusicPlaylistItem, idx = 0, shuffle = false) => {
    if (!pl.tracks || pl.tracks.length === 0) return;
    const startIdx = shuffle ? Math.floor(Math.random() * pl.tracks.length) : idx;
    onStartPlayback({
      playlistId: pl.id,
      playlistTitle: pl.title,
      trackIndex: startIdx,
      tracks: pl.tracks,
      shuffle,
    });
  };

  const canManagePlaylist = (pl: MusicPlaylistItem) =>
    pl.ownerUid === profile.uid || isAdmin;

  const canAddTrack = (pl: MusicPlaylistItem) =>
    canManagePlaylist(pl) || pl.isCollaborative;

  const totalTracksAll = playlists.reduce((acc, p) => acc + (p.tracks?.length ?? 0), 0);
  const paiBTracks = paiBFavorites?.tracks ?? [];
  const paiBLiked = Boolean(paiBFavorites?.likedByUids?.includes(profile.uid));

  return (
    <div className="space-y-6 pb-20">
      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4 pb-5 border-b border-slate-200 dark:border-slate-800">
        <div>
          <p className="text-xs font-semibold text-[#9F7C1F] dark:text-[#D4B04C] mb-1">
            Terhubung YouTube Music · Putar Musik Bebas &amp; Playlist Bersama
          </p>
          <h1 className="text-2xl font-bold text-slate-900 dark:text-white tracking-tight flex items-center gap-2">
            <Music2 className="w-6 h-6 text-[#0F2342] dark:text-[#D4B04C]" />
            Musik Kampus
          </h1>
          <p className="text-sm text-slate-600 dark:text-slate-400 mt-1">
            Dengarkan lagu atau playlist apa saja dari YouTube / YouTube Music, upload file musik sendiri (MP3/M4A/WAV/OGG), jelajahi <strong>Lagu Favorit Mahasiswa PAI-B</strong>, dan bagikan playlist antar mahasiswa.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <a
            href="https://music.youtube.com"
            target="_blank"
            rel="noopener noreferrer"
            className="inline-flex items-center gap-1.5 px-3.5 py-2.5 rounded-lg border border-red-200 dark:border-red-900/70 bg-red-50/80 dark:bg-red-950/30 text-red-700 dark:text-red-300 text-xs font-semibold hover:bg-red-100 dark:hover:bg-red-950/60 transition-colors"
          >
            <ExternalLink className="w-3.5 h-3.5" />
            YouTube Music
          </a>
          <button
            onClick={() => {
              setShowCreateForm((v) => !v);
              setErrorMsg('');
            }}
            className="inline-flex items-center gap-1.5 px-4 py-2.5 rounded-lg bg-[#0F2342] hover:bg-[#16315A] text-white text-xs font-semibold transition-colors"
          >
            <Plus className="w-4 h-4" />
            {showCreateForm ? 'Tutup Form' : 'Buat Playlist'}
          </button>
        </div>
      </div>

      {/* PUTAR MUSIK APA SAJA BAR */}
      <div className="bg-gradient-to-br from-[#0F2342] to-[#16315A] text-white rounded-xl p-5 space-y-3.5 shadow-sm">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div>
            <p className="text-xs font-bold text-[#D4B04C] flex items-center gap-1.5">
              <Sparkles className="w-3.5 h-3.5" />
              Putar Musik Apa Saja (Bebas Akses)
            </p>
            <p className="text-xs text-slate-200/90 mt-0.5">
              Tempel link lagu/playlist YouTube Music, ketik judul lagu untuk mencari, atau klik <strong>Upload File</strong> untuk memutar file musik dari perangkat Anda.
            </p>
          </div>
          {currentTrack && playback?.playlistId === 'quick_play' && (
            <button
              type="button"
              onClick={() => void handleSaveCurrentQuickToPaiB()}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-[#D4B04C] hover:bg-[#c5a13d] text-[#081224] text-xs font-bold whitespace-nowrap"
            >
              <Heart className="w-3.5 h-3.5" />
              Simpan ke Favorit PAI-B
            </button>
          )}
        </div>

        <form onSubmit={handleQuickPlaySubmit} className="flex flex-col sm:flex-row gap-2">
          <div className="relative flex-1">
            <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
            <input
              value={quickInput}
              onChange={(e) => setQuickInput(e.target.value)}
              placeholder="Tempel link YouTube Music / playlist, atau ketik judul lagu & artis..."
              className="w-full pl-9 pr-3 py-2.5 text-sm rounded-lg bg-white text-slate-900 placeholder:text-slate-400 focus:outline-none focus:ring-2 focus:ring-[#D4B04C]"
            />
          </div>
          <button
            type="submit"
            disabled={quickBusy}
            className="inline-flex items-center justify-center gap-1.5 px-4 py-2.5 rounded-lg bg-[#D4B04C] hover:bg-[#c5a13d] text-[#081224] text-xs font-bold whitespace-nowrap disabled:opacity-60"
          >
            <Play className="w-3.5 h-3.5 fill-current" />
            {quickBusy
              ? 'Memuat...'
              : quickVideoId || quickListId
              ? 'Putar Sekarang'
              : 'Cari di YT Music'}
          </button>
          <input
            ref={quickFileInputRef}
            type="file"
            accept="audio/*,.mp3,.m4a,.wav,.ogg,.aac,.flac"
            onChange={handleQuickLocalFileChange}
            className="hidden"
          />
          <button
            type="button"
            disabled={quickBusy}
            onClick={() => quickFileInputRef.current?.click()}
            className="inline-flex items-center justify-center gap-1.5 px-3.5 py-2.5 rounded-lg bg-emerald-600 hover:bg-emerald-500 text-white text-xs font-semibold whitespace-nowrap disabled:opacity-60"
            title="Pilih file MP3/M4A/WAV/OGG dari perangkat (maks. 15 MB)"
          >
            <Upload className="w-3.5 h-3.5" />
            Upload File
          </button>
          {quickInput.trim() && !quickVideoId && !quickListId && (
            <a
              href={buildYouTubeSearchUrl(quickInput)}
              target="_blank"
              rel="noopener noreferrer"
              className="inline-flex items-center justify-center gap-1.5 px-3.5 py-2.5 rounded-lg bg-white/15 hover:bg-white/25 text-white text-xs font-semibold whitespace-nowrap"
            >
              <ExternalLink className="w-3.5 h-3.5" />
              YouTube
            </a>
          )}
        </form>

        <div className="flex flex-wrap items-center gap-1.5">
          <span className="text-[11px] text-slate-300 mr-1">Jelajahi cepat:</span>
          {QUICK_MOOD_SEARCHES.map((mood) => (
            <a
              key={mood}
              href={buildYouTubeMusicSearchUrl(mood)}
              target="_blank"
              rel="noopener noreferrer"
              className="px-2.5 py-1 rounded-md bg-white/10 hover:bg-white/20 text-[11px] font-medium text-white transition-colors"
            >
              {mood}
            </a>
          ))}
        </div>
      </div>

      {/* Section Navigation */}
      <div className="flex flex-wrap gap-1 p-1 bg-slate-200/70 dark:bg-slate-800/70 rounded-lg self-start w-fit">
        {(
          [
            { id: 'semua', label: 'Semua' },
            { id: 'favorit_paib', label: `Lagu Favorit PAI-B (${paiBTracks.length})` },
            { id: 'playlist', label: `Playlist Mahasiswa (${regularPlaylists.length})` },
          ] as const
        ).map((tab) => (
          <button
            key={tab.id}
            onClick={() => setSection(tab.id)}
            className={`px-3.5 py-1.5 text-xs font-semibold rounded-md whitespace-nowrap transition-colors ${
              section === tab.id
                ? 'bg-white dark:bg-[#0F1A2E] text-slate-900 dark:text-white shadow-sm'
                : 'text-slate-600 dark:text-slate-400'
            }`}
          >
            {tab.label}
          </button>
        ))}
      </div>

      {/* Feedback banners */}
      {feedback && (
        <div className="p-3 rounded-lg bg-emerald-50 dark:bg-emerald-950/40 border border-emerald-200 dark:border-emerald-900 text-xs text-emerald-800 dark:text-emerald-300 flex items-center justify-between gap-2">
          <span>{feedback}</span>
          <button onClick={() => setFeedback('')} aria-label="Tutup pesan">
            <X className="w-3.5 h-3.5" />
          </button>
        </div>
      )}
      {errorMsg && (
        <div className="p-3 rounded-lg bg-red-50 dark:bg-red-950/40 border border-red-200 dark:border-red-900 text-xs text-red-700 dark:text-red-300 flex items-center justify-between gap-2">
          <span>{errorMsg}</span>
          <button onClick={() => setErrorMsg('')} aria-label="Tutup error">
            <X className="w-3.5 h-3.5" />
          </button>
        </div>
      )}

      {/* Create Playlist Form */}
      {showCreateForm && (
        <form
          onSubmit={handleCreatePlaylist}
          className="bg-white dark:bg-[#0F1A2E] border border-slate-200 dark:border-slate-800 rounded-xl p-5 space-y-4"
        >
          <h2 className="text-sm font-bold text-slate-900 dark:text-white flex items-center gap-2">
            <ListMusic className="w-4 h-4 text-[#B8922E]" />
            Buat Playlist Baru (Publik Kampus)
          </h2>
          <div className="grid sm:grid-cols-2 gap-3">
            <div>
              <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">
                Nama Playlist <span className="text-red-600">*</span>
              </label>
              <input
                required
                value={newTitle}
                onChange={(e) => setNewTitle(e.target.value)}
                placeholder="Contoh: Fokus Nugas PAI-B"
                className="w-full px-3 py-2 text-sm rounded-lg border border-slate-300 dark:border-slate-700 bg-transparent text-slate-900 dark:text-white"
              />
            </div>
            <div>
              <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">
                Kategori Musik
              </label>
              <select
                value={newCategory}
                onChange={(e) => setNewCategory(e.target.value)}
                className="w-full px-3 py-2 text-sm rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-[#0F1A2E] text-slate-900 dark:text-white"
              >
                {MUSIC_CATEGORIES.map((c) => (
                  <option key={c} value={c}>{c}</option>
                ))}
              </select>
            </div>
            <div className="sm:col-span-2">
              <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">
                Deskripsi Singkat (Opsional)
              </label>
              <input
                value={newDesc}
                onChange={(e) => setNewDesc(e.target.value)}
                placeholder="Ceritakan suasana atau rekomendasi lagu untuk playlist ini..."
                className="w-full px-3 py-2 text-sm rounded-lg border border-slate-300 dark:border-slate-700 bg-transparent text-slate-900 dark:text-white"
              />
            </div>
          </div>

          <div className="flex flex-wrap items-center justify-between gap-4 pt-1">
            <div>
              <p className="text-xs font-medium text-slate-700 dark:text-slate-300 mb-1.5">
                Warna Sampul Playlist
              </p>
              <div className="flex flex-wrap gap-2">
                {MUSIC_COVER_COLORS.map((c) => (
                  <button
                    type="button"
                    key={c.id}
                    onClick={() => setNewColor(c.id)}
                    title={c.label}
                    className={`w-7 h-7 rounded-lg transition-transform ${
                      newColor === c.id ? 'ring-2 ring-offset-2 ring-[#B8922E] scale-110' : 'opacity-80 hover:opacity-100'
                    }`}
                    style={{ backgroundColor: c.id }}
                    aria-label={c.label}
                  />
                ))}
              </div>
            </div>

            <label className="flex items-center gap-2 text-xs text-slate-700 dark:text-slate-300 cursor-pointer">
              <input
                type="checkbox"
                checked={newCollab}
                onChange={(e) => setNewCollab(e.target.checked)}
                className="rounded border-slate-300"
              />
              Izinkan mahasiswa lain ikut menambahkan lagu (Kolaborasi)
            </label>
          </div>

          <div className="flex justify-end gap-2 pt-2 border-t border-slate-100 dark:border-slate-800">
            <button
              type="button"
              onClick={() => setShowCreateForm(false)}
              className="px-4 py-2 rounded-lg border border-slate-300 dark:border-slate-700 text-xs font-medium text-slate-700 dark:text-slate-300"
            >
              Batal
            </button>
            <button
              type="submit"
              disabled={savingPlaylist}
              className="px-4 py-2 rounded-lg bg-[#0F2342] text-white text-xs font-semibold disabled:opacity-60"
            >
              {savingPlaylist ? 'Menyimpan...' : 'Simpan Playlist'}
            </button>
          </div>
        </form>
      )}

      {/* BAGIAN BARU: LAGU FAVORIT MAHASISWA PAI-B */}
      {(section === 'semua' || section === 'favorit_paib') && (
        <section className="bg-white dark:bg-[#0F1A2E] border border-[#D4B04C]/50 dark:border-[#D4B04C]/40 rounded-xl overflow-hidden shadow-sm">
          <div className="p-5 bg-gradient-to-r from-[#0F2342] via-[#173561] to-[#065F46] text-white flex flex-col sm:flex-row sm:items-center justify-between gap-4">
            <div className="flex items-center gap-4 min-w-0">
              <div className="w-16 h-16 rounded-xl bg-white/10 border border-white/20 flex items-center justify-center shrink-0">
                <Heart className="w-8 h-8 text-[#D4B04C] fill-[#D4B04C]" />
              </div>
              <div className="min-w-0">
                <p className="text-[11px] font-bold uppercase tracking-wider text-[#D4B04C]">
                  Koleksi Kolaborasi Kelas · Publik Semua Mahasiswa
                </p>
                <h2 className="text-xl font-bold leading-tight truncate">
                  Lagu Favorit Mahasiswa PAI-B
                </h2>
                <p className="text-xs text-slate-200/90 mt-0.5">
                  {paiBTracks.length} lagu favorit terkumpul ·{' '}
                  {paiBFavorites?.likedByUids?.length ?? 0} suka · Semua mahasiswa bisa menambah &amp; memutar
                </p>
              </div>
            </div>

            <div className="flex flex-wrap items-center gap-2 shrink-0">
              <button
                type="button"
                disabled={paiBTracks.length === 0}
                onClick={() => paiBFavorites && startPlay(paiBFavorites, 0, false)}
                className="inline-flex items-center gap-1.5 px-4 py-2 rounded-lg bg-[#D4B04C] hover:bg-[#c5a13d] text-[#081224] text-xs font-bold disabled:opacity-50"
              >
                <Play className="w-3.5 h-3.5 fill-current" />
                Putar Semua
              </button>
              <button
                type="button"
                disabled={paiBTracks.length === 0}
                onClick={() => paiBFavorites && startPlay(paiBFavorites, 0, true)}
                className="inline-flex items-center gap-1.5 px-3 py-2 rounded-lg bg-white/15 hover:bg-white/25 text-white text-xs font-semibold disabled:opacity-50"
              >
                <Shuffle className="w-3.5 h-3.5" />
                Acak
              </button>
              {paiBFavorites && (
                <button
                  type="button"
                  onClick={() => void handleToggleLike(paiBFavorites)}
                  className="inline-flex items-center gap-1 px-3 py-2 rounded-lg bg-white/15 hover:bg-white/25 text-white text-xs font-semibold"
                >
                  <Heart className={`w-3.5 h-3.5 ${paiBLiked ? 'fill-rose-400 text-rose-400' : ''}`} />
                  {paiBFavorites.likedByUids?.length ?? 0}
                </button>
              )}
            </div>
          </div>

          <div className="p-5 space-y-4">
            {/* Form tambah lagu favorit PAI-B */}
            <form
              onSubmit={handleAddPaiBFavorite}
              className="bg-slate-50 dark:bg-slate-900/40 border border-slate-200 dark:border-slate-800 rounded-xl p-4 space-y-3"
            >
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div className="flex flex-wrap items-center gap-2.5">
                  <p className="text-xs font-bold text-slate-900 dark:text-white flex items-center gap-1.5">
                    <Plus className="w-3.5 h-3.5 text-[#B8922E]" />
                    Tambahkan Lagu Favorit PAI-B
                  </p>
                  <div className="inline-flex p-0.5 rounded-lg bg-slate-200/80 dark:bg-slate-800 text-[11px] font-semibold">
                    <button
                      type="button"
                      onClick={() => setFavMode('youtube')}
                      className={`px-2.5 py-1 rounded-md transition-colors ${
                        favMode === 'youtube'
                          ? 'bg-white dark:bg-[#0F1A2E] text-slate-900 dark:text-white shadow-sm'
                          : 'text-slate-600 dark:text-slate-400'
                      }`}
                    >
                      Link YouTube
                    </button>
                    <button
                      type="button"
                      onClick={() => setFavMode('upload')}
                      className={`px-2.5 py-1 rounded-md transition-colors inline-flex items-center gap-1 ${
                        favMode === 'upload'
                          ? 'bg-white dark:bg-[#0F1A2E] text-emerald-700 dark:text-emerald-400 shadow-sm'
                          : 'text-slate-600 dark:text-slate-400'
                      }`}
                    >
                      <Upload className="w-3 h-3" />
                      Upload File
                    </button>
                  </div>
                </div>
                {favMode === 'youtube' && (
                  <a
                    href={buildYouTubeMusicSearchUrl(favTitle || 'Lagu Favorit Indonesia')}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="text-[11px] font-semibold text-red-700 dark:text-red-400 hover:underline inline-flex items-center gap-1"
                  >
                    Cari link di YouTube Music <ExternalLink className="w-3 h-3" />
                  </a>
                )}
              </div>

              {favMode === 'youtube' ? (
                <>
                  <div className="grid sm:grid-cols-12 gap-2.5">
                    <input
                      required
                      value={favUrl}
                      onChange={(e) => {
                        const val = e.target.value;
                        setFavUrl(val);
                        if (extractYouTubeId(val)) void handleAutoFillFav(val);
                      }}
                      placeholder="Tempel link lagu YouTube / YouTube Music..."
                      className="sm:col-span-5 px-3 py-2 text-xs rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-[#0F1A2E] text-slate-900 dark:text-white"
                    />
                    <input
                      required
                      value={favTitle}
                      onChange={(e) => setFavTitle(e.target.value)}
                      placeholder={favFetching ? 'Mengambil judul...' : 'Judul lagu'}
                      className="sm:col-span-3 px-3 py-2 text-xs rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-[#0F1A2E] text-slate-900 dark:text-white"
                    />
                    <input
                      value={favArtist}
                      onChange={(e) => setFavArtist(e.target.value)}
                      placeholder={favFetching ? 'Mengambil artis...' : 'Artis / Penyanyi'}
                      className="sm:col-span-2 px-3 py-2 text-xs rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-[#0F1A2E] text-slate-900 dark:text-white"
                    />
                    <button
                      type="submit"
                      disabled={favSaving}
                      className="sm:col-span-2 px-3 py-2 rounded-lg bg-[#0F2342] hover:bg-[#16315A] text-white text-xs font-semibold disabled:opacity-60 whitespace-nowrap"
                    >
                      {favSaving ? 'Menyimpan...' : '+ Favoritkan'}
                    </button>
                  </div>
                  {favPreviewId && (
                    <div className="flex items-center gap-2.5 text-xs text-emerald-700 dark:text-emerald-400">
                      <img
                        src={buildYouTubeThumbnailUrl(favPreviewId)}
                        alt="Pratinjau"
                        className="w-12 h-8 rounded object-cover"
                      />
                      <span>Link valid terdeteksi ({favPreviewId}) — siap ditambahkan ke Favorit PAI-B!</span>
                    </div>
                  )}
                </>
              ) : (
                <div className="space-y-2.5">
                  <div className="grid sm:grid-cols-12 gap-2.5">
                    <div className="sm:col-span-5">
                      <input
                        ref={favFileInputRef}
                        type="file"
                        accept="audio/*,.mp3,.m4a,.wav,.ogg,.aac,.flac"
                        onChange={handleSelectFavFile}
                        className="hidden"
                      />
                      <button
                        type="button"
                        onClick={() => favFileInputRef.current?.click()}
                        className="w-full px-3 py-2 text-xs rounded-lg border border-dashed border-emerald-500/70 bg-white dark:bg-[#0F1A2E] text-slate-700 dark:text-slate-200 hover:bg-emerald-50 dark:hover:bg-emerald-950/30 flex items-center justify-center gap-1.5 truncate"
                      >
                        <FileAudio className="w-3.5 h-3.5 text-emerald-600 shrink-0" />
                        <span className="truncate">
                          {favFile
                            ? `${favFile.name} (${formatFileSize(favFile.size)})`
                            : 'Pilih file MP3 / M4A / WAV / OGG (maks. 15 MB)'}
                        </span>
                      </button>
                    </div>
                    <input
                      required
                      value={favTitle}
                      onChange={(e) => setFavTitle(e.target.value)}
                      placeholder="Judul lagu"
                      className="sm:col-span-3 px-3 py-2 text-xs rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-[#0F1A2E] text-slate-900 dark:text-white"
                    />
                    <input
                      value={favArtist}
                      onChange={(e) => setFavArtist(e.target.value)}
                      placeholder="Artis / Pengirim"
                      className="sm:col-span-2 px-3 py-2 text-xs rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-[#0F1A2E] text-slate-900 dark:text-white"
                    />
                    <button
                      type="submit"
                      disabled={favSaving || !favFile}
                      className="sm:col-span-2 px-3 py-2 rounded-lg bg-emerald-700 hover:bg-emerald-600 text-white text-xs font-semibold disabled:opacity-60 whitespace-nowrap"
                    >
                      {favSaving ? `Upload ${favProgress ?? 0}%` : 'Upload & Favoritkan'}
                    </button>
                  </div>
                  {favProgress !== null && (
                    <div className="w-full h-1.5 rounded-full bg-slate-200 dark:bg-slate-800 overflow-hidden">
                      <div
                        className="h-full bg-emerald-600 transition-all duration-150"
                        style={{ width: `${favProgress}%` }}
                      />
                    </div>
                  )}
                </div>
              )}
            </form>

            {/* Daftar lagu favorit PAI-B */}
            {paiBTracks.length === 0 ? (
              <div className="py-8 text-center text-sm text-slate-500 dark:text-slate-400">
                Belum ada lagu di daftar <strong>Lagu Favorit Mahasiswa PAI-B</strong>. Jadilah yang pertama menambahkan lagu favoritmu di atas!
              </div>
            ) : (
              <div className="grid sm:grid-cols-2 gap-2.5">
                {paiBTracks.map((track, idx) => {
                  const isActive =
                    currentTrack?.id === track.id &&
                    playback?.playlistId === PAI_B_FAVORITES_ID;
                  const canDel =
                    isAdmin ||
                    paiBFavorites?.ownerUid === profile.uid ||
                    track.addedByUid === profile.uid;
                  const isUpload = track.sourceType === 'upload' || Boolean(track.audioUrl && !track.youtubeId);
                  return (
                    <div
                      key={track.id}
                      className={`p-2.5 rounded-lg border flex items-center gap-3 transition-colors ${
                        isActive
                          ? 'bg-blue-50 dark:bg-slate-800 border-[#0F2342] dark:border-[#D4B04C]'
                          : 'bg-slate-50/50 dark:bg-slate-900/20 border-slate-200 dark:border-slate-800 hover:bg-slate-100/70 dark:hover:bg-slate-800/40'
                      }`}
                    >
                      <button
                        type="button"
                        onClick={() => paiBFavorites && startPlay(paiBFavorites, idx, false)}
                        className={`relative w-14 h-10 rounded overflow-hidden shrink-0 group flex items-center justify-center ${
                          track.youtubeId
                            ? 'bg-slate-200 dark:bg-slate-800'
                            : 'bg-emerald-700 text-white'
                        }`}
                        aria-label={`Putar ${track.title}`}
                      >
                        {track.youtubeId ? (
                          <img
                            src={buildYouTubeThumbnailUrl(track.youtubeId)}
                            alt={track.title}
                            className="w-full h-full object-cover"
                          />
                        ) : (
                          <FileAudio className="w-5 h-5" />
                        )}
                        <span className="absolute inset-0 bg-black/40 flex items-center justify-center opacity-0 group-hover:opacity-100 transition-opacity">
                          <Play className="w-4 h-4 text-white fill-white" />
                        </span>
                      </button>

                      <div
                        className="min-w-0 flex-1 cursor-pointer"
                        onClick={() => paiBFavorites && startPlay(paiBFavorites, idx, false)}
                      >
                        <p className="text-xs font-bold text-slate-900 dark:text-white truncate">
                          {idx + 1}. {track.title}
                        </p>
                        <p className="text-[11px] text-slate-500 dark:text-slate-400 truncate">
                          {track.artist} · oleh {track.addedByName}
                          {isUpload && track.fileSizeBytes
                            ? ` · File (${formatFileSize(track.fileSizeBytes)})`
                            : isUpload
                            ? ' · File Upload'
                            : ''}
                        </p>
                      </div>

                      <div className="flex items-center gap-1 shrink-0">
                        {track.youtubeId ? (
                          <a
                            href={buildYouTubeMusicUrl(track.youtubeId)}
                            target="_blank"
                            rel="noopener noreferrer"
                            className="p-1.5 rounded-md text-slate-500 hover:text-red-600 hover:bg-red-50 dark:hover:bg-red-950/30"
                            title="Buka di YouTube Music"
                          >
                            <ExternalLink className="w-3.5 h-3.5" />
                          </a>
                        ) : isSafeAudioUrl(track.audioUrl) && track.audioUrl?.startsWith('https://') ? (
                          <a
                            href={track.audioUrl}
                            target="_blank"
                            rel="noopener noreferrer"
                            className="p-1.5 rounded-md text-emerald-600 hover:bg-emerald-50 dark:hover:bg-emerald-950/30"
                            title="Buka / unduh file audio"
                          >
                            <ExternalLink className="w-3.5 h-3.5" />
                          </a>
                        ) : null}
                        {canDel && paiBFavorites && (
                          <button
                            type="button"
                            onClick={() => void handleRemoveTrack(paiBFavorites, track.id)}
                            className="p-1.5 rounded-md text-slate-400 hover:text-red-600 hover:bg-red-50 dark:hover:bg-red-950/30"
                            title="Hapus dari favorit PAI-B"
                          >
                            <Trash2 className="w-3.5 h-3.5" />
                          </button>
                        )}
                      </div>
                    </div>
                  );
                })}
              </div>
            )}
          </div>
        </section>
      )}

      {/* PLAYLIST MAHASISWA LAINNYA */}
      {(section === 'semua' || section === 'playlist') && (
        <div className="space-y-4">
          <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-3">
            <div className="flex flex-wrap gap-1 p-1 bg-slate-200/70 dark:bg-slate-800/70 rounded-lg self-start">
              {(
                [
                  { id: 'semua', label: `Semua (${regularPlaylists.length})` },
                  { id: 'saya', label: 'Playlist Saya' },
                  { id: 'disukai', label: 'Disukai' },
                  { id: 'kolaborasi', label: 'Kolaborasi' },
                ] as const
              ).map((t) => (
                <button
                  key={t.id}
                  onClick={() => setFilterTab(t.id)}
                  className={`px-3 py-1.5 text-xs font-medium rounded-md whitespace-nowrap transition-colors ${
                    filterTab === t.id
                      ? 'bg-white dark:bg-[#0F1A2E] text-slate-900 dark:text-white shadow-sm'
                      : 'text-slate-600 dark:text-slate-400'
                  }`}
                >
                  {t.label}
                </button>
              ))}
            </div>

            <div className="flex flex-wrap items-center gap-2">
              <div className="relative flex-1 sm:w-64">
                <Search className="w-3.5 h-3.5 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
                <input
                  value={searchQuery}
                  onChange={(e) => setSearchQuery(e.target.value)}
                  placeholder="Cari playlist, lagu, artis, pembuat..."
                  className="w-full pl-8 pr-3 py-2 text-xs rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-[#0F1A2E] text-slate-900 dark:text-white"
                />
              </div>
              <select
                value={categoryFilter}
                onChange={(e) => setCategoryFilter(e.target.value)}
                className="px-3 py-2 text-xs rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-[#0F1A2E] text-slate-900 dark:text-white"
              >
                <option value="semua">Semua Kategori</option>
                {MUSIC_CATEGORIES.map((c) => (
                  <option key={c} value={c}>{c}</option>
                ))}
              </select>
            </div>
          </div>

          <div className="grid lg:grid-cols-12 gap-5 items-start">
            <div className={selectedPlaylist ? 'lg:col-span-5 space-y-3' : 'lg:col-span-12'}>
              <div className="flex items-center justify-between text-xs text-slate-500 dark:text-slate-400 mb-2">
                <span>
                  Menampilkan <strong className="text-slate-800 dark:text-slate-200">{filteredPlaylists.length}</strong> playlist mahasiswa · {totalTracksAll} total lagu kampus
                </span>
              </div>

              {filteredPlaylists.length === 0 ? (
                <div className="bg-white dark:bg-[#0F1A2E] border border-slate-200 dark:border-slate-800 rounded-xl p-10 text-center space-y-3">
                  <Music2 className="w-8 h-8 mx-auto text-slate-400" />
                  <p className="text-sm font-medium text-slate-700 dark:text-slate-300">
                    Belum ada playlist mahasiswa pada filter ini.
                  </p>
                  <button
                    onClick={() => setShowCreateForm(true)}
                    className="inline-flex items-center gap-1.5 px-4 py-2 rounded-lg bg-[#0F2342] text-white text-xs font-semibold"
                  >
                    <Plus className="w-3.5 h-3.5" />
                    Buat Playlist Baru
                  </button>
                </div>
              ) : (
                <div
                  className={`grid gap-3 ${
                    selectedPlaylist
                      ? 'grid-cols-1 sm:grid-cols-2 lg:grid-cols-1'
                      : 'grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4'
                  }`}
                >
                  {filteredPlaylists.map((pl) => {
                    const isSelected = selectedPlaylistId === pl.id;
                    const isLiked = pl.likedByUids?.includes(profile.uid);
                    const firstThumb = pl.tracks?.[0]?.youtubeId
                      ? buildYouTubeThumbnailUrl(pl.tracks[0].youtubeId)
                      : '';
                    const isPlayingThis = playback?.playlistId === pl.id;
                    return (
                      <div
                        key={pl.id}
                        onClick={() => setSelectedPlaylistId(pl.id)}
                        className={`group rounded-xl border p-3.5 cursor-pointer transition-all bg-white dark:bg-[#0F1A2E] ${
                          isSelected
                            ? 'border-[#0F2342] dark:border-[#D4B04C] ring-1 ring-[#0F2342]/20 dark:ring-[#D4B04C]/30'
                            : 'border-slate-200 dark:border-slate-800 hover:border-slate-300 dark:hover:border-slate-700'
                        }`}
                      >
                        <div className="flex gap-3">
                          <div
                            className="relative w-16 h-16 rounded-lg overflow-hidden shrink-0 flex items-center justify-center text-white shadow-sm"
                            style={{ backgroundColor: pl.coverColor || '#0F2342' }}
                          >
                            {firstThumb ? (
                              <img
                                src={firstThumb}
                                alt={pl.title}
                                className="w-full h-full object-cover"
                              />
                            ) : (
                              <Music2 className="w-7 h-7 opacity-90" />
                            )}
                            {pl.tracks?.length > 0 && (
                              <button
                                type="button"
                                onClick={(e) => {
                                  e.stopPropagation();
                                  startPlay(pl, 0, false);
                                }}
                                aria-label={`Putar ${pl.title}`}
                                className="absolute inset-0 bg-black/40 opacity-0 group-hover:opacity-100 transition-opacity flex items-center justify-center"
                              >
                                {isPlayingThis ? (
                                  <Pause className="w-6 h-6 text-white fill-white" />
                                ) : (
                                  <Play className="w-6 h-6 text-white fill-white ml-0.5" />
                                )}
                              </button>
                            )}
                          </div>

                          <div className="min-w-0 flex-1">
                            <div className="flex items-start justify-between gap-2">
                              <h3 className="text-sm font-bold text-slate-900 dark:text-white truncate">
                                {pl.title}
                              </h3>
                              <button
                                type="button"
                                onClick={(e) => {
                                  e.stopPropagation();
                                  void handleToggleLike(pl);
                                }}
                                aria-label="Sukai playlist"
                                className={`shrink-0 inline-flex items-center gap-0.5 text-[11px] font-mono ${
                                  isLiked
                                    ? 'text-rose-600 dark:text-rose-400'
                                    : 'text-slate-400 hover:text-rose-500'
                                }`}
                              >
                                <Heart className={`w-3.5 h-3.5 ${isLiked ? 'fill-current' : ''}`} />
                                {pl.likedByUids?.length ?? 0}
                              </button>
                            </div>

                            <p className="text-[11px] text-slate-500 dark:text-slate-400 truncate mt-0.5">
                              Oleh {pl.ownerName}
                            </p>

                            <div className="flex flex-wrap items-center gap-2 mt-2 text-[11px] text-slate-600 dark:text-slate-300">
                              <span className="font-mono tabular-nums font-semibold">
                                {pl.tracks?.length ?? 0} lagu
                              </span>
                              <span className="text-slate-300 dark:text-slate-600">·</span>
                              <span className="truncate">{pl.category}</span>
                              {pl.isCollaborative && (
                                <span
                                  className="inline-flex items-center gap-0.5 text-[10px] font-semibold text-emerald-700 dark:text-emerald-400"
                                  title="Playlist kolaborasi: mahasiswa lain bisa tambah lagu"
                                >
                                  <Users className="w-3 h-3" />
                                  Kolab
                                </span>
                              )}
                            </div>
                          </div>
                        </div>
                      </div>
                    );
                  })}
                </div>
              )}
            </div>

            {selectedPlaylist && (
              <div className="lg:col-span-7 bg-white dark:bg-[#0F1A2E] border border-slate-200 dark:border-slate-800 rounded-xl overflow-hidden">
                <div
                  className="p-6 text-white relative"
                  style={{
                    background: `linear-gradient(135deg, ${selectedPlaylist.coverColor || '#0F2342'} 0%, #081224 100%)`,
                  }}
                >
                  <button
                    onClick={() => setSelectedPlaylistId(null)}
                    className="absolute top-4 right-4 p-1.5 rounded-lg bg-white/10 hover:bg-white/20 text-white"
                    aria-label="Tutup detail playlist"
                  >
                    <X className="w-4 h-4" />
                  </button>

                  <p className="text-[11px] uppercase tracking-wider font-semibold text-[#D4B04C]">
                    Playlist Publik Kampus · {selectedPlaylist.category}
                  </p>
                  <h2 className="text-2xl font-bold mt-1 pr-8">{selectedPlaylist.title}</h2>
                  {selectedPlaylist.description && (
                    <p className="text-xs text-slate-200/90 mt-1.5 max-w-xl">
                      {selectedPlaylist.description}
                    </p>
                  )}
                  <p className="text-xs text-slate-300 mt-3">
                    Dibuat oleh <strong className="text-white">{selectedPlaylist.ownerName}</strong>
                    {selectedPlaylist.ownerNim ? ` (${selectedPlaylist.ownerNim})` : ''} ·{' '}
                    {selectedPlaylist.tracks?.length ?? 0} lagu · {selectedPlaylist.likedByUids?.length ?? 0} suka
                  </p>

                  <div className="flex flex-wrap items-center gap-2 mt-4">
                    <button
                      onClick={() => startPlay(selectedPlaylist, 0, false)}
                      disabled={!selectedPlaylist.tracks?.length}
                      className="inline-flex items-center gap-1.5 px-4 py-2 rounded-lg bg-[#D4B04C] hover:bg-[#c5a13d] text-[#081224] text-xs font-bold disabled:opacity-50"
                    >
                      <Play className="w-3.5 h-3.5 fill-current" />
                      Putar Semua
                    </button>
                    <button
                      onClick={() => startPlay(selectedPlaylist, 0, true)}
                      disabled={!selectedPlaylist.tracks?.length}
                      className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg bg-white/15 hover:bg-white/25 text-white text-xs font-semibold disabled:opacity-50"
                    >
                      <Shuffle className="w-3.5 h-3.5" />
                      Acak
                    </button>
                    <button
                      onClick={() => void handleToggleLike(selectedPlaylist)}
                      className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg bg-white/15 hover:bg-white/25 text-white text-xs font-semibold"
                    >
                      <Heart
                        className={`w-3.5 h-3.5 ${
                          selectedPlaylist.likedByUids?.includes(profile.uid)
                            ? 'fill-rose-400 text-rose-400'
                            : ''
                        }`}
                      />
                      {selectedPlaylist.likedByUids?.includes(profile.uid) ? 'Disukai' : 'Sukai'}
                    </button>
                    {canManagePlaylist(selectedPlaylist) && (
                      <>
                        <button
                          onClick={() => void handleToggleCollaborative(selectedPlaylist)}
                          className="inline-flex items-center gap-1.5 px-3 py-2 rounded-lg bg-white/10 hover:bg-white/20 text-white text-xs font-medium"
                        >
                          <Users className="w-3.5 h-3.5" />
                          {selectedPlaylist.isCollaborative ? 'Kolab: ON' : 'Kolab: OFF'}
                        </button>
                        <button
                          onClick={() => void handleDeletePlaylist(selectedPlaylist)}
                          className="inline-flex items-center gap-1 px-3 py-2 rounded-lg bg-red-600/80 hover:bg-red-600 text-white text-xs font-medium"
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                          Hapus
                        </button>
                      </>
                    )}
                  </div>
                </div>

                <div className="p-5 space-y-5">
                  {canAddTrack(selectedPlaylist) ? (
                    <form
                      onSubmit={handleAddTrack}
                      className="bg-slate-50 dark:bg-slate-900/40 border border-slate-200 dark:border-slate-800 rounded-xl p-4 space-y-3"
                    >
                      <div className="flex flex-wrap items-center justify-between gap-2">
                        <div className="flex flex-wrap items-center gap-2.5">
                          <p className="text-xs font-bold text-slate-900 dark:text-white flex items-center gap-1.5">
                            <Plus className="w-3.5 h-3.5 text-[#B8922E]" />
                            Tambah Lagu
                          </p>
                          <div className="inline-flex p-0.5 rounded-lg bg-slate-200/80 dark:bg-slate-800 text-[11px] font-semibold">
                            <button
                              type="button"
                              onClick={() => setTrackMode('youtube')}
                              className={`px-2.5 py-1 rounded-md transition-colors ${
                                trackMode === 'youtube'
                                  ? 'bg-white dark:bg-[#0F1A2E] text-slate-900 dark:text-white shadow-sm'
                                  : 'text-slate-600 dark:text-slate-400'
                              }`}
                            >
                              Link YouTube
                            </button>
                            <button
                              type="button"
                              onClick={() => setTrackMode('upload')}
                              className={`px-2.5 py-1 rounded-md transition-colors inline-flex items-center gap-1 ${
                                trackMode === 'upload'
                                  ? 'bg-white dark:bg-[#0F1A2E] text-emerald-700 dark:text-emerald-400 shadow-sm'
                                  : 'text-slate-600 dark:text-slate-400'
                              }`}
                            >
                              <Upload className="w-3 h-3" />
                              Upload File
                            </button>
                          </div>
                        </div>
                        {trackMode === 'youtube' && (
                          <a
                            href={buildYouTubeMusicSearchUrl(trackTitle || selectedPlaylist.title)}
                            target="_blank"
                            rel="noopener noreferrer"
                            className="text-[11px] font-semibold text-red-700 dark:text-red-400 hover:underline inline-flex items-center gap-1"
                          >
                            Cari di YouTube Music <ExternalLink className="w-3 h-3" />
                          </a>
                        )}
                      </div>

                      {trackMode === 'youtube' ? (
                        <>
                          <div className="grid sm:grid-cols-2 gap-2.5">
                            <div className="sm:col-span-2">
                              <input
                                required
                                value={trackUrl}
                                onChange={(e) => {
                                  const val = e.target.value;
                                  setTrackUrl(val);
                                  if (extractYouTubeId(val)) void handleAutoFillTrack(val);
                                }}
                                placeholder="Tempel link music.youtube.com / youtube.com / youtu.be..."
                                className="w-full px-3 py-2 text-xs rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-[#0F1A2E] text-slate-900 dark:text-white"
                              />
                            </div>
                            <input
                              required
                              value={trackTitle}
                              onChange={(e) => setTrackTitle(e.target.value)}
                              placeholder={fetchingMeta ? 'Mengambil judul...' : 'Judul lagu'}
                              className="px-3 py-2 text-xs rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-[#0F1A2E] text-slate-900 dark:text-white"
                            />
                            <input
                              value={trackArtist}
                              onChange={(e) => setTrackArtist(e.target.value)}
                              placeholder={fetchingMeta ? 'Mengambil artis...' : 'Artis / Penyanyi'}
                              className="px-3 py-2 text-xs rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-[#0F1A2E] text-slate-900 dark:text-white"
                            />
                          </div>

                          {previewYouTubeId && (
                            <div className="flex items-center gap-3 p-2 rounded-lg bg-white dark:bg-[#0F1A2E] border border-slate-200 dark:border-slate-700">
                              <img
                                src={buildYouTubeThumbnailUrl(previewYouTubeId)}
                                alt="Pratinjau lagu"
                                className="w-16 h-10 rounded object-cover shrink-0"
                              />
                              <div className="min-w-0 flex-1 text-xs">
                                <p className="font-semibold text-slate-900 dark:text-white truncate">
                                  {trackTitle || 'Link YouTube Music valid'}
                                </p>
                                <p className="text-[11px] text-emerald-700 dark:text-emerald-400">
                                  ID terdeteksi: {previewYouTubeId} · Siap ditambahkan
                                </p>
                              </div>
                            </div>
                          )}
                        </>
                      ) : (
                        <div className="grid sm:grid-cols-2 gap-2.5">
                          <div className="sm:col-span-2">
                            <input
                              ref={trackFileInputRef}
                              type="file"
                              accept="audio/*,.mp3,.m4a,.wav,.ogg,.aac,.flac"
                              onChange={handleSelectTrackFile}
                              className="hidden"
                            />
                            <button
                              type="button"
                              onClick={() => trackFileInputRef.current?.click()}
                              className="w-full px-3 py-2.5 text-xs rounded-lg border border-dashed border-emerald-500/70 bg-white dark:bg-[#0F1A2E] text-slate-700 dark:text-slate-200 hover:bg-emerald-50 dark:hover:bg-emerald-950/30 flex items-center justify-center gap-2"
                            >
                              <FileAudio className="w-4 h-4 text-emerald-600 shrink-0" />
                              <span className="truncate">
                                {trackFile
                                  ? `${trackFile.name} (${formatFileSize(trackFile.size)})`
                                  : 'Pilih file musik MP3 / M4A / WAV / OGG / AAC (maks. 15 MB)'}
                              </span>
                            </button>
                          </div>
                          <input
                            required
                            value={trackTitle}
                            onChange={(e) => setTrackTitle(e.target.value)}
                            placeholder="Judul lagu"
                            className="px-3 py-2 text-xs rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-[#0F1A2E] text-slate-900 dark:text-white"
                          />
                          <input
                            value={trackArtist}
                            onChange={(e) => setTrackArtist(e.target.value)}
                            placeholder="Artis / Pengirim"
                            className="px-3 py-2 text-xs rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-[#0F1A2E] text-slate-900 dark:text-white"
                          />
                          {trackProgress !== null && (
                            <div className="sm:col-span-2 w-full h-1.5 rounded-full bg-slate-200 dark:bg-slate-800 overflow-hidden">
                              <div
                                className="h-full bg-emerald-600 transition-all duration-150"
                                style={{ width: `${trackProgress}%` }}
                              />
                            </div>
                          )}
                        </div>
                      )}

                      <div className="flex justify-end">
                        <button
                          type="submit"
                          disabled={savingTrack || (trackMode === 'upload' && !trackFile)}
                          className={`inline-flex items-center gap-1.5 px-4 py-2 rounded-lg text-white text-xs font-semibold disabled:opacity-60 ${
                            trackMode === 'upload'
                              ? 'bg-emerald-700 hover:bg-emerald-600'
                              : 'bg-[#0F2342] hover:bg-[#16315A]'
                          }`}
                        >
                          {trackMode === 'upload' ? (
                            <Upload className="w-3.5 h-3.5" />
                          ) : (
                            <Plus className="w-3.5 h-3.5" />
                          )}
                          {savingTrack
                            ? trackMode === 'upload'
                              ? `Mengunggah ${trackProgress ?? 0}%...`
                              : 'Menambahkan...'
                            : trackMode === 'upload'
                            ? 'Upload & Tambahkan'
                            : 'Tambahkan ke Playlist'}
                        </button>
                      </div>
                    </form>
                  ) : (
                    <div className="p-3 rounded-lg bg-slate-50 dark:bg-slate-900/40 border border-slate-200 dark:border-slate-800 text-xs text-slate-600 dark:text-slate-400">
                      Playlist ini hanya dapat ditambah lagunya oleh pembuat ({selectedPlaylist.ownerName}). Anda tetap bisa memutar, menyukai, dan melihat semua lagunya!
                    </div>
                  )}

                  <div className="space-y-1">
                    <p className="text-xs font-bold text-slate-700 dark:text-slate-300 pb-2 border-b border-slate-100 dark:border-slate-800">
                      Daftar Lagu ({selectedPlaylist.tracks?.length ?? 0}/50)
                    </p>
                    {!selectedPlaylist.tracks || selectedPlaylist.tracks.length === 0 ? (
                      <p className="text-sm text-slate-500 dark:text-slate-400 py-8 text-center">
                        Belum ada lagu di playlist ini. Tempel link YouTube Music atau upload file MP3 di atas untuk mulai mengisi!
                      </p>
                    ) : (
                      <div className="divide-y divide-slate-100 dark:divide-slate-800">
                        {selectedPlaylist.tracks.map((track, idx) => {
                          const isActive =
                            currentTrack?.id === track.id &&
                            playback?.playlistId === selectedPlaylist.id;
                          const canDelTrack =
                            canManagePlaylist(selectedPlaylist) ||
                            track.addedByUid === profile.uid;
                          const isUpload = track.sourceType === 'upload' || Boolean(track.audioUrl && !track.youtubeId);
                          return (
                            <div
                              key={track.id}
                              className={`py-2.5 px-2 rounded-lg flex items-center gap-3 transition-colors ${
                                isActive
                                  ? 'bg-blue-50 dark:bg-slate-800/80'
                                  : 'hover:bg-slate-50 dark:hover:bg-slate-800/40'
                              }`}
                            >
                              <button
                                type="button"
                                onClick={() => startPlay(selectedPlaylist, idx, false)}
                                className="w-7 text-center text-xs font-mono text-slate-500 shrink-0 hover:text-[#0F2342] dark:hover:text-[#D4B04C]"
                                aria-label={`Putar ${track.title}`}
                              >
                                {isActive ? (
                                  <Play className="w-3.5 h-3.5 mx-auto text-[#0F2342] dark:text-[#D4B04C] fill-current" />
                                ) : (
                                  idx + 1
                                )}
                              </button>

                              {track.youtubeId ? (
                                <img
                                  src={buildYouTubeThumbnailUrl(track.youtubeId)}
                                  alt={track.title}
                                  onClick={() => startPlay(selectedPlaylist, idx, false)}
                                  className="w-12 h-9 rounded object-cover shrink-0 cursor-pointer bg-slate-200 dark:bg-slate-800"
                                />
                              ) : (
                                <div
                                  onClick={() => startPlay(selectedPlaylist, idx, false)}
                                  className="w-12 h-9 rounded shrink-0 cursor-pointer bg-emerald-700 text-white flex items-center justify-center"
                                >
                                  <FileAudio className="w-4 h-4" />
                                </div>
                              )}

                              <div
                                className="min-w-0 flex-1 cursor-pointer"
                                onClick={() => startPlay(selectedPlaylist, idx, false)}
                              >
                                <p
                                  className={`text-xs font-bold truncate ${
                                    isActive
                                      ? 'text-[#0F2342] dark:text-[#D4B04C]'
                                      : 'text-slate-900 dark:text-white'
                                  }`}
                                >
                                  {track.title}
                                </p>
                                <p className="text-[11px] text-slate-500 dark:text-slate-400 truncate">
                                  {track.artist} · oleh {track.addedByName}
                                  {isUpload && track.fileSizeBytes
                                    ? ` · File (${formatFileSize(track.fileSizeBytes)})`
                                    : isUpload
                                    ? ' · File Upload'
                                    : ''}
                                </p>
                              </div>

                              <div className="flex items-center gap-1 shrink-0">
                                {track.youtubeId ? (
                                  <a
                                    href={buildYouTubeMusicUrl(track.youtubeId)}
                                    target="_blank"
                                    rel="noopener noreferrer"
                                    title="Buka di YouTube Music"
                                    className="p-1.5 rounded-md text-slate-500 hover:text-red-600 hover:bg-red-50 dark:hover:bg-red-950/30"
                                    aria-label="Buka di YouTube Music"
                                  >
                                    <ExternalLink className="w-3.5 h-3.5" />
                                  </a>
                                ) : isSafeAudioUrl(track.audioUrl) && track.audioUrl?.startsWith('https://') ? (
                                  <a
                                    href={track.audioUrl}
                                    target="_blank"
                                    rel="noopener noreferrer"
                                    title="Buka / unduh file audio"
                                    className="p-1.5 rounded-md text-emerald-600 hover:bg-emerald-50 dark:hover:bg-emerald-950/30"
                                    aria-label="Buka file audio"
                                  >
                                    <ExternalLink className="w-3.5 h-3.5" />
                                  </a>
                                ) : null}
                                {canDelTrack && (
                                  <button
                                    type="button"
                                    onClick={() => void handleRemoveTrack(selectedPlaylist, track.id)}
                                    title="Hapus lagu"
                                    className="p-1.5 rounded-md text-slate-400 hover:text-red-600 hover:bg-red-50 dark:hover:bg-red-950/30"
                                    aria-label="Hapus lagu"
                                  >
                                    <Trash2 className="w-3.5 h-3.5" />
                                  </button>
                                )}
                              </div>
                            </div>
                          );
                        })}
                      </div>
                    )}
                  </div>
                </div>
              </div>
            )}
          </div>
        </div>
      )}
    </div>
  );
};
