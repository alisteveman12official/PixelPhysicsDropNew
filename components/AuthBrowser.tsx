import React, { useState, useEffect } from 'react';
import { useAuth } from '../contexts/AuthContext';
import { db, handleFirestoreError, OperationType } from '../lib/firebase';
import { collection, query, limit, getDocs, orderBy, setDoc, doc, serverTimestamp, where, deleteDoc, updateDoc, getDoc, onSnapshot } from 'firebase/firestore';
import { X, Globe, Save, Search, User as UserIcon, Lock, Unlock, Trash2, Key, EyeOff, Heart, Award, ShieldAlert, Power } from 'lucide-react';

interface AuthBrowserProps {
  isVisible: boolean;
  onClose: () => void;
  onLoadContraption: (data: string) => void;
  getContraptionData: () => string;
}

export const AuthBrowser: React.FC<AuthBrowserProps> = ({ isVisible, onClose, onLoadContraption, getContraptionData }) => {
  const { user, loading, signInWithGoogle, logout } = useAuth();
  const [activeTab, setActiveTab] = useState<'browse' | 'my-levels' | 'secret' | 'share' | 'profile' | 'moderation'>('browse');
  const [contraptions, setContraptions] = useState<any[]>([]);
  const [myContraptions, setMyContraptions] = useState<any[]>([]);
  const [loadingPosts, setLoadingPosts] = useState(false);
  const [saveName, setSaveName] = useState('');
  const [isPrivate, setIsPrivate] = useState(false);
  const [savePin, setSavePin] = useState('');
  const [saving, setSaving] = useState(false);
  
  const [searchQuery, setSearchQuery] = useState('');
  const [secretId, setSecretId] = useState('');
  const [secretPin, setSecretPin] = useState('');
  const [secretError, setSecretError] = useState('');
  
  const [viewingProfile, setViewingProfile] = useState<{ id: string, name: string } | null>(null);
  const [profileData, setProfileData] = useState<{ contraptions: any[], totalLikes: number } | null>(null);
  const [likedContraptions, setLikedContraptions] = useState<Record<string, boolean>>({});
  
  const [adminUids, setAdminUids] = useState<string[]>([]);
  const [isFrozen, setIsFrozen] = useState(false);
  const [userModStatus, setUserModStatus] = useState<any>(null); // For bans and warnings
  const [userProgress, setUserProgress] = useState<{points?: number, unlockedAutounfix?: boolean, lastClaimDate?: string, currentStreak?: number} | null>(null);
  const [viewingProfileProgress, setViewingProfileProgress] = useState<{points?: number} | null>(null);
  const isAdmin = user?.email === 'alistevemail12yt@gmail.com';

  const [realtimePts, setRealtimePts] = useState(0);
  const [ticker, setTicker] = useState(0);

  const [toastMsg, setToastMsg] = useState("");
  const showToast = (msg: string) => {
    setToastMsg(msg);
    setTimeout(() => setToastMsg(""), 3500);
  };

  const [isSigningIn, setIsSigningIn] = useState(false);
  const [signInError, setSignInError] = useState<string | null>(null);

  const handleGoogleSignIn = async () => {
    setIsSigningIn(true);
    setSignInError(null);
    try {
      await signInWithGoogle();
      showToast("Signed in successfully!");
    } catch (err: any) {
      console.error("Sign in error:", err);
      let errorText = "Sign in failed. Please try again.";
      if (err?.code === 'auth/popup-blocked') {
        errorText = "Sign-in popup was blocked by your browser. Please allow popups.";
      } else if (err?.code === 'auth/popup-closed-by-user') {
        errorText = "Sign-in popup was closed before completing.";
      } else if (err?.code === 'auth/unauthorized-domain') {
        errorText = "This domain is not authorized in Firebase Authentication.";
      } else if (err?.code === 'auth/operation-not-supported-in-this-environment') {
        errorText = "Popups not supported in this environment (e.g. file://). Please run on http://localhost.";
      } else if (err?.message) {
        errorText = err.message;
      }
      setSignInError(errorText);
      showToast(errorText);
    } finally {
      setIsSigningIn(false);
    }
  };

  const [giftDialog, setGiftDialog] = useState<number | null>(null);
  const [giftInputFieldValue, setGiftInputFieldValue] = useState("");

  useEffect(() => {
    let sub1: any;
    let sub2: any;
    if (user) {
       sub1 = onSnapshot(doc(db, 'userProgress', user.uid), snap => {
          if (snap.exists()) setUserProgress(snap.data() as any);
       });
    } else {
       setUserProgress(null);
    }
    
    if (viewingProfile) {
       sub2 = onSnapshot(doc(db, 'userProgress', viewingProfile.id), snap => {
          if (snap.exists()) setViewingProfileProgress(snap.data() as any);
          else setViewingProfileProgress({points: 0});
       });
    } else {
       setViewingProfileProgress(null);
    }

    const interval = setInterval(() => {
       setRealtimePts(getLocalPoints());
       setTicker(t => t + 1);
    }, 1000);

    return () => { if (sub1) sub1(); if (sub2) sub2(); clearInterval(interval); };
  }, [user, viewingProfile]);

  useEffect(() => {
    const unsub = onSnapshot(doc(db, 'system', 'serverState'), snap => {
       if (snap.exists()) {
          setAdminUids(snap.data().adminUids || []);
          setIsFrozen(!!snap.data().isFrozen);
       }
    });
    return () => unsub();
  }, []);
  
  useEffect(() => {
    if (user) {
      const stored = localStorage.getItem(`likes_${user.uid}`);
      if (stored) {
         try { setLikedContraptions(JSON.parse(stored)); } catch(e) {}
      }
    } else {
      setLikedContraptions({});
    }
  }, [user]);

  useEffect(() => {
    if (isVisible && activeTab === 'browse') {
      loadRecentContraptions();
    } else if (isVisible && activeTab === 'my-levels' && user) {
      loadMyContraptions();
    } else if (isVisible && activeTab === 'profile' && viewingProfile) {
      loadProfile(viewingProfile.id);
    }
  }, [isVisible, activeTab, user, viewingProfile]);

  useEffect(() => {
    let modUnsub: any = null;
    if (isVisible && activeTab === 'profile' && viewingProfile && isAdmin) {
      modUnsub = onSnapshot(doc(db, 'userModeration', viewingProfile.id), snap => {
         if (snap.exists()) {
            setUserModStatus(snap.data());
         } else {
            setUserModStatus(null);
         }
      });
    }
    return () => { if (modUnsub) modUnsub(); };
  }, [isVisible, activeTab, viewingProfile, isAdmin]);

  const getLocalPoints = () => {
       let pts = 0;
       const sp = Number(localStorage.getItem('totalSpawned') || 0);
       const usedB = localStorage.getItem('betaToolUsed') === 'true';
       const maxS = localStorage.getItem('maxedSettings') === 'true';
       let toolsList: string[] = [];
       try { toolsList = JSON.parse(localStorage.getItem('toolsUsed') || '[]'); } catch(e) {}
       
       if (sp >= 100) pts += 10;
       if (sp >= 500) pts += 15;
       if (sp >= 1000) pts += 20;
       if (sp >= 1500) pts += 30;
       if (sp >= 2000) pts += 40;
       
       // Allow endless earning
       if (sp > 2000) pts += Math.floor((sp - 2000) / 10);

       if (usedB) pts += 20;
       if (maxS) pts += 30;
       if (toolsList.filter(t => t !== 'water').length >= 12) pts += 40;
       return pts;
  };

  const handleGiftPoints = async (amount: number, overrideTargetUid?: string) => {
     if (!user) return;
     
     let targetUid = overrideTargetUid || viewingProfile?.id || user.uid;
     
     if (!overrideTargetUid && (!viewingProfile || viewingProfile.id === user.uid)) {
        // Need to prompt for ID
        setGiftInputFieldValue("");
        setGiftDialog(amount);
        return;
     }
     
     if (!isAdmin) {
         if ((userProgress?.points || 0) < amount) return showToast("You don't have enough points!");
         if (targetUid === user.uid) return showToast("You cannot gift points to yourself!");
         
         const now = new Date().toDateString();
         let currentDayGifts = (userProgress as any)?.dailyGiftsSent || 0;
         if ((userProgress as any)?.lastGiftDate !== now) {
            currentDayGifts = 0;
         }
         if (currentDayGifts >= 5) {
            return showToast("You can only gift 5 times per day!");
         }
         
         await setDoc(doc(db, 'userProgress', user.uid), { 
            points: (userProgress?.points || 0) - amount,
            dailyGiftsSent: currentDayGifts + 1,
            lastGiftDate: now
         }, { merge: true });
     }
     
     try {
        const targetDoc = await getDoc(doc(db, 'userProgress', targetUid));
        const currentTargetPts = targetDoc.data()?.points || 0;
        await setDoc(doc(db, 'userProgress', targetUid), { points: currentTargetPts + amount }, { merge: true });
        showToast(`Gifted ${amount} points to ${targetUid}!`);
     } catch (e) {
        showToast("Failed to find or update user. Ensure the User ID is correct.");
     }
  };

  const loadProfile = async (uid: string) => {
    setLoadingPosts(true);
    try {
      const q = query(collection(db, 'contraptions'), where('authorId', '==', uid));
      const snapshot = await getDocs(q);
      const items = snapshot.docs.map(doc => ({ id: doc.id, ...(doc.data() as any) })).filter(c => !c.isPrivate);
      items.sort((a,b) => {
         const tA = a.createdAt?.toMillis ? a.createdAt.toMillis() : 0;
         const tB = b.createdAt?.toMillis ? b.createdAt.toMillis() : 0;
         return tB - tA;
      });
      const tLikes = items.reduce((acc, curr) => acc + (curr.likesCount || 0), 0);
      setProfileData({ contraptions: items, totalLikes: tLikes });
    } catch (error) {
      console.error(error);
    } finally {
      setLoadingPosts(false);
    }
  };

  const loadRecentContraptions = async () => {
    setLoadingPosts(true);
    try {
      const q = query(collection(db, 'contraptions'), orderBy('createdAt', 'desc'), limit(100));
      const snapshot = await getDocs(q);
      const items = snapshot.docs.map(doc => ({ id: doc.id, ...(doc.data() as any) })).filter(c => !c.isPrivate);
      setContraptions(items);
    } catch (error) {
      handleFirestoreError(error, OperationType.LIST, 'contraptions');
    } finally {
      setLoadingPosts(false);
    }
  };

  const loadMyContraptions = async () => {
    if (!user) return;
    setLoadingPosts(true);
    try {
      const q = query(collection(db, 'contraptions'), where('authorId', '==', user.uid));
      const snapshot = await getDocs(q);
      const items = snapshot.docs.map(doc => ({ id: doc.id, ...(doc.data() as any) }));
      items.sort((a: any, b: any) => {
         const tA = a.createdAt?.toMillis ? a.createdAt.toMillis() : 0;
         const tB = b.createdAt?.toMillis ? b.createdAt.toMillis() : 0;
         return tB - tA;
      });
      setMyContraptions(items);
    } catch (error) {
       handleFirestoreError(error, OperationType.LIST, 'contraptions');
    } finally {
       setLoadingPosts(false);
    }
  };

  const filteredContraptions = contraptions.filter(c => 
     c.name.toLowerCase().includes(searchQuery.toLowerCase()) || 
     c.authorName.toLowerCase().includes(searchQuery.toLowerCase())
  );

  const handleLike = async (c: any) => {
    if (!user) {
      showToast("Please sign in to like levels!");
      return;
    }
    const alreadyLiked = likedContraptions[c.id];
    const newLikes = (c.likesCount || 0) + (alreadyLiked ? -1 : 1);
    
    // Optimistic UI update
    setLikedContraptions(prev => {
       const n = {...prev, [c.id]: !alreadyLiked};
       localStorage.setItem(`likes_${user.uid}`, JSON.stringify(n));
       return n;
    });
    setContraptions(prev => prev.map(p => p.id === c.id ? {...p, likesCount: newLikes} : p));
    if (activeTab === 'profile' && profileData) {
       setProfileData(prev => prev ? {
           ...prev, 
           contraptions: prev.contraptions.map(p => p.id === c.id ? {...p, likesCount: newLikes} : p),
           totalLikes: prev.totalLikes + (alreadyLiked ? -1 : 1)
       } : prev);
    }
    
    try {
      await updateDoc(doc(db, 'contraptions', c.id), { likesCount: newLikes });
    } catch(e) {
      handleFirestoreError(e, OperationType.UPDATE, 'contraptions');
      // revert on failure if really needed, but ignoring for simplicity
    }
  };

  const handleShare = async () => {
    if (!user || !saveName.trim()) return;
    setSaving(true);
    try {
      const dataStr = getContraptionData();
      const newRef = doc(collection(db, 'contraptions'));
      await setDoc(newRef, {
        authorId: user.uid,
        authorName: user.displayName || 'Anonymous Engineer',
        name: saveName.substring(0, 100),
        data: dataStr.substring(0, 500000),
        isPrivate,
        pin: savePin.trim() || null,
        createdAt: serverTimestamp()
      });
      setActiveTab('my-levels');
      setSaveName('');
      setIsPrivate(false);
      setSavePin('');
      loadMyContraptions();
    } catch (error) {
      handleFirestoreError(error, OperationType.CREATE, 'contraptions');
    } finally {
      setSaving(false);
    }
  };

  const handleDelete = async (id: string) => {
    // Replaced confirm with immediate delete
    try {
       await deleteDoc(doc(db, 'contraptions', id));
       setMyContraptions(prev => prev.filter(c => c.id !== id));
       showToast("Level deleted!");
    } catch(err) {
       handleFirestoreError(err, OperationType.DELETE, 'contraptions');
    }
  };

  const handleTogglePrivate = async (item: any) => {
    try {
       await updateDoc(doc(db, 'contraptions', item.id), { isPrivate: !item.isPrivate });
       setMyContraptions(prev => prev.map(c => c.id === item.id ? { ...c, isPrivate: !item.isPrivate } : c));
    } catch(err) {
       handleFirestoreError(err, OperationType.UPDATE, 'contraptions');
    }
  };

  const handleLoadSecret = async () => {
    if (!secretId.trim()) return;
    
    if (secretId.trim() === 'iwantbrok') {
      onLoadContraption('iwantbrok');
      onClose();
      setSecretId('');
      setSecretPin('');
      return;
    }
    
    setSecretError('');
    try {
      const d = await getDoc(doc(db, 'contraptions', secretId.trim()));
      if (d.exists()) {
        const data = d.data();
        if (data.pin && data.pin !== secretPin.trim()) {
          setSecretError('Incorrect PIN code.');
          return;
        }
        onLoadContraption(data.data);
        onClose();
        setSecretId('');
        setSecretPin('');
      } else {
        setSecretError('Level not found.');
      }
    } catch(err) {
      handleFirestoreError(err, OperationType.GET, 'contraptions');
    }
  };

  if (!isVisible) return null;

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-950/80 backdrop-blur-sm">
      <div className="bg-slate-900 border border-slate-700/50 rounded-2xl shadow-2xl w-full max-w-4xl overflow-hidden flex flex-col max-h-[85vh] pointer-events-auto">
        <div className="flex justify-between items-center p-4 border-b border-slate-800 bg-slate-900/50 flex-wrap gap-4">
          <div className="flex gap-2 flex-wrap">
            <button 
              onClick={() => setActiveTab('browse')}
              className={`flex items-center gap-2 px-3 py-2 rounded-lg font-medium transition-colors ${activeTab === 'browse' ? 'bg-indigo-500/20 text-indigo-400' : 'text-slate-400 hover:text-slate-200 hover:bg-slate-800'}`}
            >
              <Globe size={18} /> Community
            </button>
            <button 
              onClick={() => setActiveTab('my-levels')}
              className={`flex items-center gap-2 px-3 py-2 rounded-lg font-medium transition-colors ${activeTab === 'my-levels' ? 'bg-teal-500/20 text-teal-400' : 'text-slate-400 hover:text-slate-200 hover:bg-slate-800'}`}
            >
              <UserIcon size={18} /> My Levels
            </button>
            <button 
              onClick={() => setActiveTab('secret')}
              className={`flex items-center gap-2 px-3 py-2 rounded-lg font-medium transition-colors ${activeTab === 'secret' ? 'bg-amber-500/20 text-amber-400' : 'text-slate-400 hover:text-slate-200 hover:bg-slate-800'}`}
            >
              <Key size={18} /> Secret Levels
            </button>
            <button 
              onClick={() => setActiveTab('share')}
              className={`flex items-center gap-2 px-3 py-2 rounded-lg font-medium transition-colors ${activeTab === 'share' ? 'bg-pink-500/20 text-pink-400' : 'text-slate-400 hover:text-slate-200 hover:bg-slate-800'}`}
            >
              <Save size={18} /> Share Yours
            </button>
            {user && (
              <button 
                onClick={() => {
                  setViewingProfile({ id: user.uid, name: user.displayName || 'Me' });
                  setActiveTab('profile');
                }}
                className={`flex items-center gap-2 px-3 py-2 rounded-lg font-medium transition-colors ${activeTab === 'profile' && viewingProfile?.id === user.uid ? 'bg-purple-500/20 text-purple-400' : 'text-slate-400 hover:text-slate-200 hover:bg-slate-800'}`}
              >
                <Award size={18} /> Profile & Achievements
              </button>
            )}
            {isAdmin && (
              <button 
                onClick={() => setActiveTab('moderation')}
                className={`flex items-center gap-2 px-3 py-2 rounded-lg font-medium transition-colors ${activeTab === 'moderation' ? 'bg-red-500/20 text-red-500' : 'text-slate-400 hover:text-slate-200 hover:bg-slate-800'}`}
              >
                <ShieldAlert size={18} /> Moderation
              </button>
            )}
          </div>
          <div className="flex items-center gap-3 shrink-0">
            {!user ? (
              <button
                onClick={handleGoogleSignIn}
                disabled={isSigningIn}
                className="flex items-center gap-2 px-3.5 py-2 rounded-xl font-bold text-xs text-white bg-indigo-600 hover:bg-indigo-500 transition-all shadow-md disabled:opacity-50 cursor-pointer"
              >
                <UserIcon size={14} /> {isSigningIn ? 'Signing in...' : 'Sign In'}
              </button>
            ) : (
              <div className="flex items-center gap-2">
                <span className="text-xs text-slate-400 max-w-[120px] truncate font-medium">{user.displayName || 'Engineer'}</span>
                <button
                  onClick={logout}
                  className="text-xs text-slate-400 hover:text-white px-2.5 py-1.5 rounded-lg bg-slate-800 hover:bg-slate-700 transition-colors"
                >
                  Sign out
                </button>
              </div>
            )}
            <button onClick={onClose} className="p-2 text-slate-400 hover:text-white rounded-lg hover:bg-slate-800 transition-colors shrink-0">
              <X size={20} />
            </button>
          </div>
        </div>

        <div className="flex-1 overflow-y-auto p-6 flex flex-col gap-6 custom-scrollbar">
          {activeTab === 'share' && (
            <div className="flex flex-col flex-1 items-center justify-center min-h-[300px] text-center max-w-md mx-auto w-full gap-6">
              {!user ? (
                <>
                  <div className="w-16 h-16 bg-slate-800 rounded-full flex items-center justify-center mb-2">
                    <UserIcon size={32} className="text-slate-400" />
                  </div>
                  <h2 className="text-2xl font-bold text-white">Join the Community</h2>
                  <p className="text-slate-400 text-sm">Sign in with your Google account to save physics contraptions and share them with the world.</p>
                  <button 
                    disabled={isSigningIn}
                    onClick={handleGoogleSignIn}
                    className="flex items-center justify-center gap-3 px-6 py-3.5 bg-white text-slate-900 hover:bg-slate-100 font-bold rounded-xl transition-all shadow-lg hover:shadow-xl disabled:opacity-60 cursor-pointer"
                  >
                    <svg className="w-5 h-5 shrink-0" viewBox="0 0 24 24">
                      <path fill="#4285F4" d="M22.56 12.25c0-.78-.07-1.53-.2-2.25H12v4.26h5.92c-.26 1.37-1.04 2.53-2.21 3.31v2.77h3.57c2.08-1.92 3.28-4.74 3.28-8.09z"/>
                      <path fill="#34A853" d="M12 23c2.97 0 5.46-.98 7.28-2.66l-3.57-2.77c-.98.66-2.23 1.06-3.71 1.06-2.86 0-5.29-1.93-6.16-4.53H2.18v2.84C3.99 20.53 7.7 23 12 23z"/>
                      <path fill="#FBBC05" d="M5.84 14.09c-.22-.66-.35-1.36-.35-2.09s.13-1.43.35-2.09V7.06H2.18C1.43 8.55 1 10.22 1 12s.43 3.45 1.18 4.94l2.85-2.22.81-.63z"/>
                      <path fill="#EA4335" d="M12 5.38c1.62 0 3.06.56 4.21 1.64l3.15-3.15C17.45 2.09 14.97 1 12 1 7.7 1 3.99 3.47 2.18 7.06l3.66 2.84c.87-2.6 3.3-4.52 6.16-4.52z"/>
                    </svg>
                    <span>{isSigningIn ? 'Signing in...' : 'Continue with Google'}</span>
                  </button>
                  {signInError && (
                    <div className="text-red-400 text-xs bg-red-500/10 border border-red-500/30 rounded-lg p-3 max-w-sm text-center">
                      {signInError}
                    </div>
                  )}
                </>
              ) : (
                <div className="w-full flex flex-col gap-4 text-left">
                  <div className="flex items-center justify-between">
                    <h2 className="text-xl font-bold text-white">Share Contraption</h2>
                    <button onClick={logout} className="text-sm text-slate-500 hover:text-slate-300">Sign out</button>
                  </div>
                  <div className="bg-slate-800/50 p-4 rounded-xl border border-slate-700/50 space-y-4">
                    <div>
                      <label className="block text-sm font-medium text-slate-400 mb-2">Contraption Name</label>
                      <input 
                        type="text" 
                        value={saveName}
                        onChange={(e) => setSaveName(e.target.value)}
                        maxLength={100}
                        placeholder="My awesome machine..."
                        className="w-full bg-slate-900 border border-slate-700 rounded-lg px-4 py-3 text-white placeholder-slate-600 focus:outline-none focus:ring-2 focus:ring-indigo-500 focus:border-indigo-500 transition-all font-medium"
                      />
                    </div>
                    <div className="flex items-center gap-3">
                      <input 
                        type="checkbox" 
                        id="isPrivate" 
                        checked={isPrivate} 
                        onChange={(e) => setIsPrivate(e.target.checked)} 
                        className="w-4 h-4 bg-slate-900 border-slate-700 rounded accent-indigo-500"
                      />
                      <label htmlFor="isPrivate" className="text-sm font-medium text-slate-300 flex items-center gap-2">
                        <EyeOff size={14} /> Private Level (Hide from Community)
                      </label>
                    </div>
                    <div>
                      <label className="block text-sm font-medium text-slate-400 mb-2">PIN Code (Optional)</label>
                      <input 
                        type="text" 
                        value={savePin}
                        onChange={(e) => setSavePin(e.target.value)}
                        maxLength={20}
                        placeholder="Secret code..."
                        className="w-full bg-slate-900 border border-slate-700 rounded-lg px-4 py-3 text-white placeholder-slate-600 focus:outline-none focus:ring-2 focus:ring-indigo-500 focus:border-indigo-500 transition-all font-medium"
                      />
                    </div>
                  </div>
                  <button 
                    disabled={!saveName.trim() || saving}
                    onClick={handleShare}
                    className="w-full flex items-center justify-center gap-2 px-6 py-4 bg-indigo-600 hover:bg-indigo-700 disabled:opacity-50 disabled:hover:bg-indigo-600 text-white font-bold rounded-xl transition-all shadow-lg"
                  >
                    {saving ? 'Publishing...' : <><Save size={20} /> Publish</>}
                  </button>
                </div>
              )}
            </div>
          )}

          {activeTab === 'secret' && (
            <div className="flex flex-col flex-1 items-center justify-center min-h-[300px] text-center max-w-md mx-auto w-full gap-6">
                <div className="w-16 h-16 bg-slate-800 rounded-full flex items-center justify-center mb-2">
                  <Key size={32} className="text-amber-400" />
                </div>
                <h2 className="text-2xl font-bold text-white">Load Secret Level</h2>
                <p className="text-slate-400">Enter the Level ID to play hidden contraptions.</p>
                <div className="w-full bg-slate-800/50 p-4 rounded-xl border border-slate-700/50 space-y-4">
                  <div className="text-left">
                    <label className="block text-sm font-medium text-slate-400 mb-2">Level ID</label>
                    <input 
                      type="text" 
                      value={secretId}
                      onChange={(e) => setSecretId(e.target.value)}
                      placeholder="e.g. b8c4jG39X..."
                      className="w-full bg-slate-900 border border-slate-700 rounded-lg px-4 py-3 text-white placeholder-slate-600 focus:outline-none focus:ring-2 focus:ring-amber-500 transition-all font-medium"
                    />
                  </div>
                  <div className="text-left">
                    <label className="block text-sm font-medium text-slate-400 mb-2">PIN Code (If required)</label>
                    <input 
                      type="text" 
                      value={secretPin}
                      onChange={(e) => setSecretPin(e.target.value)}
                      placeholder="Secret code..."
                      className="w-full bg-slate-900 border border-slate-700 rounded-lg px-4 py-3 text-white placeholder-slate-600 focus:outline-none focus:ring-2 focus:ring-amber-500 transition-all font-medium"
                    />
                  </div>
                  {secretError && <div className="text-red-400 text-sm font-medium">{secretError}</div>}
                </div>
                <button 
                  disabled={!secretId.trim()}
                  onClick={handleLoadSecret}
                  className="w-full flex items-center justify-center gap-2 px-6 py-4 bg-amber-600 hover:bg-amber-700 disabled:opacity-50 disabled:hover:bg-amber-600 text-white font-bold rounded-xl transition-all shadow-lg"
                >
                  <Unlock size={20} /> Access Level
                </button>
            </div>
          )}

          {activeTab === 'my-levels' && (
             <div className="space-y-6">
                {!user ? (
                   <div className="text-center p-12 text-slate-400 flex flex-col items-center gap-3">
                     <p>Sign in to view your published levels.</p>
                     <button 
                       disabled={isSigningIn}
                       onClick={handleGoogleSignIn} 
                       className="flex items-center gap-2 px-5 py-2.5 bg-indigo-600 text-white rounded-xl hover:bg-indigo-500 font-bold transition-all shadow-md disabled:opacity-50 cursor-pointer"
                     >
                       <UserIcon size={16} /> {isSigningIn ? 'Signing in...' : 'Sign In with Google'}
                     </button>
                     {signInError && <p className="text-xs text-red-400 mt-2 max-w-sm">{signInError}</p>}
                   </div>
                ) : (
                  <>
                    <h2 className="text-xl font-bold text-white flex items-center gap-2"><UserIcon size={20}/> My Published Levels</h2>
                    
                    {loadingPosts ? (
                      <div className="flex justify-center p-12"><div className="animate-spin w-8 h-8 rounded-full border-2 border-teal-500 border-t-transparent"></div></div>
                    ) : (
                      <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                        {myContraptions.map(c => (
                          <div key={c.id} className="bg-slate-800/80 p-5 rounded-xl border border-slate-700 flex flex-col gap-3 group relative w-full overflow-hidden">
                            <div className="flex justify-between items-start gap-4">
                               <h3 className="font-bold text-white text-lg truncate flex-1">{c.name}</h3>
                               <div className="flex flex-col items-end gap-1 shrink-0">
                                 <span className="text-xs text-slate-500">{c.createdAt?.toDate ? new Date(c.createdAt.toDate()).toLocaleDateString() : 'Just now'}</span>
                                 {c.isPrivate ? <span className="text-[10px] uppercase font-bold text-amber-500 px-1.5 py-0.5 bg-amber-500/10 rounded">Private</span> : <span className="text-[10px] uppercase font-bold text-indigo-400 px-1.5 py-0.5 bg-indigo-500/10 rounded">Public</span>}
                               </div>
                            </div>
                            <div className="text-xs text-slate-400 bg-slate-900 p-2 rounded flex flex-col gap-1 border border-slate-700">
                               <span className="text-slate-500">Level ID:</span>
                               <span className="font-mono text-white break-all select-all">{c.id}</span>
                            </div>
                            {c.pin && (
                                <div className="text-xs text-slate-400 flex items-center gap-2 bg-slate-900 p-2 rounded border border-slate-700">
                                  <Key size={12}/> PIN: <span className="font-mono text-white">{c.pin}</span>
                                </div>
                            )}
                            <div className="flex items-center gap-2 mt-2">
                              <button 
                                onClick={() => {
                                  onLoadContraption(c.data);
                                  onClose();
                                }}
                                className="flex-1 py-3 bg-slate-700/50 hover:bg-teal-600 transition-colors rounded-lg font-bold text-sm text-white"
                              >
                                Load
                              </button>
                              <button 
                                onClick={() => handleTogglePrivate(c)}
                                className={`p-3 transition-colors rounded-lg ${c.isPrivate ? 'bg-amber-500/20 text-amber-500 hover:bg-amber-500/30' : 'bg-indigo-500/20 text-indigo-400 hover:bg-indigo-500/30'}`}
                                title={c.isPrivate ? "Make Public" : "Make Private"}
                              >
                                {c.isPrivate ? <Lock size={18} /> : <Globe size={18} />}
                              </button>
                              <button 
                                onClick={() => handleDelete(c.id)}
                                className="p-3 transition-colors rounded-lg bg-red-500/20 text-red-500 hover:bg-red-500/30"
                                title="Delete Level"
                              >
                                <Trash2 size={18} />
                              </button>
                            </div>
                          </div>
                        ))}
                        {myContraptions.length === 0 && (
                          <div className="col-span-2 text-center p-12 text-slate-500">
                            You haven't shared any contraptions yet!
                          </div>
                        )}
                      </div>
                    )}
                  </>
                )}
             </div>
          )}

          {activeTab === 'moderation' && isAdmin && (
             <div className="space-y-6">
                <div className="bg-slate-800/50 p-6 rounded-xl border border-red-500/30">
                  <h3 className="text-xl font-bold flex items-center gap-2 text-white mb-2"><Power size={24} className={isFrozen ? "text-red-500" : "text-green-500"} /> Server Status</h3>
                  <p className="text-slate-400 mb-6 text-sm">
                    {isFrozen ? "The server is currently FROZEN. Normal users cannot play." : "The server is currently ONLINE."}
                  </p>
                  
                  <button 
                    onClick={() => {
                       setDoc(doc(db, 'system', 'serverState'), {
                         isFrozen: !isFrozen,
                         message: !isFrozen ? 'Server Temporarily Shutdown. Please wait a few minutes, then try again.' : ''
                       }, { merge: true }).catch(err => showToast("Failed: " + err.message));
                    }}
                    className={`w-full py-4 text-xl font-bold rounded-xl transition-all ${isFrozen ? 'bg-green-600 hover:bg-green-500 text-white shadow-[0_0_20px_rgba(34,197,94,0.4)]' : 'bg-red-600 hover:bg-red-500 text-white shadow-[0_0_20px_rgba(239,68,68,0.4)]'}`}
                  >
                    {isFrozen ? "Unfreeze Server" : "FREEZE SERVER"}
                  </button>
                </div>
             </div>
          )}

          {activeTab === 'profile' && viewingProfile && (
            <div className="space-y-6">
               <div className="flex items-center gap-4 bg-slate-800 p-6 rounded-xl border border-slate-700">
                  <div className="w-16 h-16 bg-gradient-to-br from-indigo-500 to-purple-500 rounded-full flex items-center justify-center text-white text-2xl font-bold shadow-lg">
                    {viewingProfile.name.charAt(0).toUpperCase()}
                  </div>
                   <div className="flex-1">
                     <h2 className={`text-2xl font-bold flex items-center gap-2 ${adminUids.includes(viewingProfile.id) ? 'text-red-500' : 'text-white'}`}>
                       {viewingProfile.name}
                       {adminUids.includes(viewingProfile.id) && <ShieldAlert size={20} className="text-red-500" />}
                     </h2>
                     <div className="text-slate-400 mt-1 flex items-center gap-4">
                        <span className="flex items-center gap-1"><UserIcon size={14}/> {profileData?.contraptions.length || 0} Levels</span>
                        <span className="flex items-center gap-1"><Heart size={14} className="text-pink-500"/> {profileData?.totalLikes || 0} Likes Received</span>
                        {user && viewingProfile.id === user.uid && (
                          <span className="flex items-center gap-1 text-amber-400 font-bold ml-2"><Award size={14}/> {adminUids.includes(viewingProfile.id) ? '∞' : (realtimePts + (userProgress?.points || 0))} Points</span>
                        )}
                        {user && viewingProfile.id !== user.uid && (
                          <span className="flex items-center gap-1 text-amber-400 font-bold ml-2"><Award size={14}/> {adminUids.includes(viewingProfile.id) ? '∞' : (viewingProfileProgress?.points || 0)} Gifted Points</span>
                        )}
                     </div>
                   </div>
                </div>
                
                {user && viewingProfile.id === user.uid && (
                  <>
                  <div className="bg-slate-800/80 p-5 rounded-xl border border-indigo-500/30 space-y-3 flex items-center justify-between">
                     <div>
                       <h3 className="text-lg font-bold text-white">Daily Reward</h3>
                       <p className="text-sm text-slate-400">Claim {5 + (userProgress?.currentStreak || 0) * 5} points today! (+5 each consecutive day)</p>
                     </div>
                     <button 
                       onClick={async () => {
                         if (!user) return;
                         const todayDate = new Date();
                         // Format as YYYY-MM-DD using local time
                         const today = todayDate.getFullYear() + '-' + String(todayDate.getMonth() + 1).padStart(2, '0') + '-' + String(todayDate.getDate()).padStart(2, '0');

                         if (userProgress?.lastClaimDate === today) return showToast("Already claimed today!");
                         
                         let streak = userProgress?.currentStreak || 0;
                         if (userProgress?.lastClaimDate) {
                             const lastDate = new Date(userProgress.lastClaimDate);
                             const diffDays = Math.floor((todayDate.getTime() - lastDate.getTime()) / (1000 * 3600 * 24));
                             if (diffDays > 1) { // more than 1 day missed
                                 streak = 0;
                             } else {
                                 streak += 1;
                             }
                         } else {
                             streak = 1;
                         }

                         const ptsToAdd = 5 + (streak - 1) * 5;
                         const pts = (userProgress?.points || 0) + ptsToAdd;
                         await setDoc(doc(db, 'userProgress', user.uid), { points: pts, lastClaimDate: today, currentStreak: streak }, { merge: true });
                         showToast(`Claimed +${ptsToAdd} points for today! Current streak: ${streak} days.`);
                       }}
                       disabled={userProgress?.lastClaimDate === (new Date().getFullYear() + '-' + String(new Date().getMonth() + 1).padStart(2, '0') + '-' + String(new Date().getDate()).padStart(2, '0'))}
                       className="px-6 py-2 bg-indigo-500 hover:bg-indigo-400 disabled:opacity-50 text-white font-bold rounded-lg shadow-lg"
                     >
                       {userProgress?.lastClaimDate === (new Date().getFullYear() + '-' + String(new Date().getMonth() + 1).padStart(2, '0') + '-' + String(new Date().getDate()).padStart(2, '0')) ? 'Claimed' : `Claim +${5 + (userProgress?.currentStreak || 0) * 5}`}
                     </button>
                  </div>
                  
                  <div className="bg-slate-800/80 p-5 rounded-xl border border-purple-500/30 space-y-3">
                    <h3 className="text-lg font-bold text-white flex items-center gap-2"><Award size={20} className="text-amber-400"/> Achievements</h3>
                    <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
                      <div className={`p-4 rounded-lg flex flex-col items-center justify-center text-center gap-2 border ${Number(localStorage.getItem('totalSpawned') || 0) >= 100 ? 'bg-amber-500/20 border-amber-500/50 text-amber-300' : 'bg-slate-900 border-slate-700 text-slate-500'}`}>
                         <div className="font-bold text-sm">100 Spawned</div>
                         <div className="text-xs">+10 pts</div>
                      </div>
                      <div className={`p-4 rounded-lg flex flex-col items-center justify-center text-center gap-2 border ${Number(localStorage.getItem('totalSpawned') || 0) >= 500 ? 'bg-amber-500/20 border-amber-500/50 text-amber-300' : 'bg-slate-900 border-slate-700 text-slate-500'}`}>
                         <div className="font-bold text-sm">500 Spawned</div>
                         <div className="text-xs">+20 pts</div>
                      </div>
                      <div className={`p-4 rounded-lg flex flex-col items-center justify-center text-center gap-2 border ${Number(localStorage.getItem('totalSpawned') || 0) >= 1000 ? 'bg-amber-500/20 border-amber-500/50 text-amber-300' : 'bg-slate-900 border-slate-700 text-slate-500'}`}>
                         <div className="font-bold text-sm">1,000 Spawned</div>
                         <div className="text-xs">+20 pts</div>
                      </div>
                      <div className={`p-4 rounded-lg flex flex-col items-center justify-center text-center gap-2 border ${Number(localStorage.getItem('totalSpawned') || 0) >= 1500 ? 'bg-amber-500/20 border-amber-500/50 text-amber-300' : 'bg-slate-900 border-slate-700 text-slate-500'}`}>
                         <div className="font-bold text-sm">1,500 Spawned</div>
                         <div className="text-xs">+30 pts</div>
                      </div>
                      <div className={`p-4 rounded-lg flex flex-col items-center justify-center text-center gap-2 border ${Number(localStorage.getItem('totalSpawned') || 0) >= 2000 ? 'bg-amber-500/20 border-amber-500/50 text-amber-300' : 'bg-slate-900 border-slate-700 text-slate-500'}`}>
                         <div className="font-bold text-sm">2,000 Spawned</div>
                         <div className="text-xs">+40 pts</div>
                      </div>
                      <div className={`p-4 rounded-lg flex flex-col items-center justify-center text-center gap-2 border ${(()=>{ try { return JSON.parse(localStorage.getItem('toolsUsed') || '[]').filter((t: string) => t !== 'water').length >= 12; } catch(e) { return false; } })() ? 'bg-amber-500/20 border-amber-500/50 text-amber-300' : 'bg-slate-900 border-slate-700 text-slate-500'}`}>
                         <div className="font-bold text-sm">Use every tool</div>
                         <div className="text-xs">+40 pts</div>
                      </div>
                      <div className={`p-4 rounded-lg flex flex-col items-center justify-center text-center gap-2 border ${localStorage.getItem('betaToolUsed') === 'true' ? 'bg-amber-500/20 border-amber-500/50 text-amber-300' : 'bg-slate-900 border-slate-700 text-slate-500'}`}>
                         <div className="font-bold text-sm">Use a beta tool</div>
                         <div className="text-xs">+20 pts</div>
                      </div>
                      <div className={`p-4 rounded-lg flex flex-col items-center justify-center text-center gap-2 border ${localStorage.getItem('maxedSettings') === 'true' ? 'bg-amber-500/20 border-amber-500/50 text-amber-300' : 'bg-slate-900 border-slate-700 text-slate-500'}`}>
                         <div className="font-bold text-sm">Maxed Settings</div>
                         <div className="text-xs">+30 pts</div>
                      </div>
                    </div>
                  </div>
                  <div className="bg-slate-800/80 p-5 rounded-xl border border-rose-500/30 space-y-3 flex items-center justify-between">
                     <div>
                       <h3 className="text-lg font-bold text-rose-400">Unlock: Autounfix Toggle</h3>
                       <p className="text-sm text-slate-400">Costs 500 points. Adds a typo to every word in-game.</p>
                     </div>
                     {userProgress?.unlockedAutounfix ? (
                       <button className="px-6 py-2 bg-slate-700 text-slate-400 font-bold rounded-lg shadow-lg cursor-default" disabled>Unlocked</button>
                     ) : (
                       <button 
                         onClick={async () => {
                           const totalP = getLocalPoints() + (userProgress?.points || 0);
                           if (!isAdmin && totalP < 500) return showToast("Not enough points!");
                           const pts = (userProgress?.points || 0) - 500;
                           await setDoc(doc(db, 'userProgress', user.uid), { points: isAdmin ? (userProgress?.points || 0) : pts, unlockedAutounfix: true }, { merge: true });
                           showToast("Autounfix toggle unlocked! You can now use it in max-out settings.");
                         }}
                         className="px-6 py-2 bg-rose-500 hover:bg-rose-400 text-white font-bold rounded-lg shadow-lg"
                       >
                         Unlock (500)
                       </button>
                     )}
                  </div>
                  </>
                )}

               {user && (viewingProfile.id !== user.uid || isAdmin) && (
                 <div className="bg-indigo-500/10 p-5 rounded-xl border border-indigo-500/30 space-y-4">
                    <h3 className="text-lg font-bold text-indigo-400">Gift Points</h3>
                    <p className="text-sm text-indigo-200/70 mb-2">{isAdmin ? "Admin: Gift free points" : "Users: Send some of your points to this user"}</p>
                    <div className="flex gap-2">
                       <button onClick={() => handleGiftPoints(10)} className="flex-1 py-2 bg-indigo-500/20 text-indigo-400 font-bold rounded hover:bg-indigo-500 hover:text-white transition-colors">10 pts</button>
                       <button onClick={() => handleGiftPoints(50)} className="flex-1 py-2 bg-indigo-500/20 text-indigo-400 font-bold rounded hover:bg-indigo-500 hover:text-white transition-colors">50 pts</button>
                       <button onClick={() => handleGiftPoints(100)} className="flex-1 py-2 bg-indigo-500/20 text-indigo-400 font-bold rounded hover:bg-indigo-500 hover:text-white transition-colors">100 pts</button>
                       {isAdmin && <button onClick={() => handleGiftPoints(1000)} className="flex-1 py-2 bg-indigo-500/20 text-indigo-400 font-bold rounded hover:bg-indigo-500 hover:text-white transition-colors">1000 pts</button>}
                    </div>
                 </div>
               )}

               {isAdmin && user && viewingProfile.id !== user.uid && (
                 <div className="bg-red-500/10 p-5 rounded-xl border border-red-500/30 space-y-4">
                   <h3 className="text-lg font-bold flex items-center gap-2 text-red-500"><ShieldAlert size={20} /> Mod Actions</h3>
                   <div className="flex gap-4">
                      {userModStatus?.isBanned ? (
                        <button 
                          onClick={() => setDoc(doc(db, 'userModeration', viewingProfile.id), { isBanned: false }, {merge: true})}
                          className="flex-1 py-2 bg-green-500/20 text-green-500 font-bold rounded hover:bg-green-500 hover:text-white transition-colors"
                        >
                          Unban User
                        </button>
                      ) : (
                        <button 
                          onClick={() => setDoc(doc(db, 'userModeration', viewingProfile.id), { isBanned: true, banReason: "Banned by admin" }, {merge: true})}
                          className="flex-1 py-2 bg-red-500/20 text-red-500 font-bold rounded hover:bg-red-500 hover:text-white transition-colors"
                        >
                          Ban User
                        </button>
                      )}
                      
                      <button 
                        onClick={() => {
                          const w = "Notice from admin" // Using a generic warning until they implement custom modal
                          if (w) setDoc(doc(db, 'userModeration', viewingProfile.id), { warnings: [...(userModStatus?.warnings||[]), w] }, {merge: true});
                        }}
                        className="flex-1 py-2 bg-orange-500/20 text-orange-500 font-bold rounded hover:bg-orange-500 hover:text-white transition-colors"
                      >
                        Issue Warning
                      </button>
                   </div>
                 </div>
               )}

               <h3 className="text-xl font-bold text-white mt-8 mb-4">Published Levels</h3>
               {loadingPosts ? (
                 <div className="flex justify-center p-12"><div className="animate-spin w-8 h-8 rounded-full border-2 border-indigo-500 border-t-transparent"></div></div>
               ) : (
                 <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                   {profileData?.contraptions.map(c => (
                     <div key={c.id} className="bg-slate-800/80 p-5 rounded-xl border border-slate-700 hover:border-slate-500 transition-all flex flex-col gap-3 group">
                       <div className="flex justify-between items-start gap-4">
                          <h3 className="font-bold text-white text-lg truncate flex-1">{c.name}</h3>
                          <div className="flex items-center gap-2 shrink-0">
                            <span className="text-xs font-bold bg-slate-900 text-pink-400 px-2 py-1 rounded-full flex items-center gap-1 border border-pink-500/30">
                              <Heart size={10} className="fill-pink-500" /> {c.likesCount || 0}
                            </span>
                          </div>
                       </div>
                       <div className="text-xs text-slate-400 bg-slate-900 p-2 rounded flex items-center justify-between border border-slate-700 opacity-50 group-hover:opacity-100 transition-opacity">
                          <span className="truncate mr-2 font-mono">{c.id}</span>
                       </div>
                       <button 
                         onClick={() => {
                           onLoadContraption(c.data);
                           onClose();
                         }}
                         className="mt-2 w-full py-2 bg-slate-700/50 hover:bg-indigo-600 transition-colors rounded-lg font-bold text-sm text-white opacity-90 group-hover:opacity-100"
                       >
                         Load Contraption
                       </button>
                     </div>
                   ))}
                   {profileData?.contraptions.length === 0 && (
                     <div className="col-span-2 text-center p-12 text-slate-500">
                       No public levels found.
                     </div>
                   )}
                 </div>
               )}
            </div>
          )}

          {activeTab === 'browse' && (
             <div className="space-y-6">
                <div className="flex items-center gap-3 bg-slate-800/50 p-2 rounded-xl border border-slate-700/50">
                   <div className="p-2 text-slate-400"><Search size={18} /></div>
                   <input type="text" placeholder="Search for contraptions or users..." value={searchQuery} onChange={(e) => setSearchQuery(e.target.value)} className="bg-transparent border-none outline-none flex-1 text-slate-300 text-sm" />
                </div>
                
                {loadingPosts ? (
                  <div className="flex justify-center p-12"><div className="animate-spin w-8 h-8 rounded-full border-2 border-indigo-500 border-t-transparent"></div></div>
                ) : (
                  <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                    {filteredContraptions.map(c => (
                      <div key={c.id} className="bg-slate-800/80 p-5 rounded-xl border border-slate-700 hover:border-slate-500 transition-all flex flex-col gap-3 group relative">
                        <div className="flex justify-between items-start gap-4">
                           <h3 className="font-bold text-white text-lg truncate flex-1">{c.name}</h3>
                           <span className="text-xs text-slate-500 shrink-0">{c.createdAt?.toDate ? new Date(c.createdAt.toDate()).toLocaleDateString() : 'Just now'}</span>
                        </div>
                        <div className="text-sm text-slate-400 flex justify-between items-center">
                           <span>By <button onClick={() => { setViewingProfile({ id: c.authorId, name: c.authorName }); setActiveTab('profile'); }} className={`hover:underline ${adminUids.includes(c.authorId) ? 'text-red-500 font-bold' : 'text-indigo-400'}`}>{c.authorName}</button></span>
                           <div className="flex items-center gap-2">
                             {isAdmin && (
                               <button 
                                 onClick={() => handleDelete(c.id)}
                                 className="px-2 py-1 bg-red-500/20 text-red-500 hover:bg-red-500 text-xs font-bold rounded"
                                 title="Admin Delete"
                               >
                                 <Trash2 size={14} />
                               </button>
                             )}
                             <button 
                               onClick={() => handleLike(c)}
                               className={`flex items-center gap-1.5 px-2 py-1 rounded-full text-xs font-bold transition-all border ${likedContraptions[c.id] ? 'bg-pink-500/20 text-pink-400 border-pink-500/40' : 'bg-slate-800 text-slate-400 border-slate-600 hover:bg-slate-700'}`}
                             >
                               <Heart size={12} className={likedContraptions[c.id] ? 'fill-pink-400' : ''} /> {c.likesCount || 0}
                             </button>
                           </div>
                        </div>
                        <div className="text-xs text-slate-400 bg-slate-900 p-2 rounded flex items-center justify-between border border-slate-700 opacity-50 group-hover:opacity-100 transition-opacity">
                           <span className="truncate mr-2 font-mono">{c.id}</span>
                        </div>
                        <button 
                          onClick={() => {
                            onLoadContraption(c.data);
                            onClose();
                          }}
                          className="mt-2 w-full py-2 bg-slate-700/50 hover:bg-indigo-600 transition-colors rounded-lg font-bold text-sm text-white opacity-90 group-hover:opacity-100"
                        >
                          Load Contraption
                        </button>
                      </div>
                    ))}
                    {contraptions.length === 0 && (
                      <div className="col-span-2 text-center p-12 text-slate-500">
                        No contraptions found.
                      </div>
                    )}
                  </div>
                )}
             </div>
          )}
        </div>
      </div>

      {/* Gift Dialog */}
      {giftDialog !== null && (
         <div className="fixed inset-0 bg-black/60 backdrop-blur-sm z-50 flex items-center justify-center p-4">
            <div className="bg-slate-900 border border-slate-700 p-6 rounded-2xl w-full max-w-sm">
               <h3 className="text-xl font-bold text-white mb-2">Gift {giftDialog} points</h3>
               <p className="text-sm text-slate-400 mb-4">Enter the User ID of the recipient:</p>
               <input 
                  type="text" 
                  value={giftInputFieldValue} 
                  onChange={(e) => setGiftInputFieldValue(e.target.value)}
                  className="w-full bg-slate-800 border border-slate-600 rounded-lg px-4 py-3 text-white mb-4"
                  placeholder="User ID (e.g. k5M...)"
               />
               <div className="flex gap-2">
                  <button onClick={() => setGiftDialog(null)} className="flex-1 py-3 text-slate-400 font-bold rounded-xl bg-slate-800 hover:bg-slate-700">Cancel</button>
                  <button onClick={() => {
                     const val = giftInputFieldValue.trim();
                     setGiftDialog(null);
                     if (val) handleGiftPoints(giftDialog, val);
                  }} className="flex-1 py-3 bg-indigo-500 text-white font-bold rounded-xl shadow-lg hover:bg-indigo-400">Gift Points</button>
               </div>
            </div>
         </div>
      )}

      {/* Global Toast */}
      {toastMsg && (
         <div className="fixed bottom-6 left-1/2 transform -translate-x-1/2 bg-slate-800 text-white px-6 py-3 rounded-full shadow-2xl border border-slate-600 z-50 pointer-events-none transition-all">
            {toastMsg}
         </div>
      )}

    </div>
  );
};
