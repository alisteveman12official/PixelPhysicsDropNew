import React, { useState, useRef, useEffect } from 'react';
import PhysicsGame, { PhysicsGameHandle } from './components/PhysicsGame';
import ControlPanel from './components/ControlPanel';
import { AuthBrowser } from './components/AuthBrowser';
import { useAuth } from './contexts/AuthContext';
import { db } from './lib/firebase';
import { doc, onSnapshot, setDoc } from 'firebase/firestore';
import { ToolType, RenderMode, GameSettings } from './types';

const App: React.FC = () => {
  const [currentTool, setCurrentTool] = useState<ToolType>('square');
  const [renderMode, setRenderMode] = useState<RenderMode>('pixel');
  const [clearTrigger, setClearTrigger] = useState(0);
  const [objectCount, setObjectCount] = useState(0);
  const [customImage, setCustomImage] = useState<string | null>(null);
  const [isBrowseOpen, setIsBrowseOpen] = useState(false);

  const physicsGameRef = useRef<PhysicsGameHandle | null>(null);
  const { user } = useAuth();

  const [isFrozen, setIsFrozen] = useState(false);
  const [frozenMessage, setFrozenMessage] = useState('');
  const [adminUids, setAdminUids] = useState<string[]>([]);
  const [userModStatus, setUserModStatus] = useState<any>(null);
  const [userProgress, setUserProgress] = useState<any>(null);

  const [settings, setSettings] = useState<GameSettings>({
    spawnSize: 50,
    gravity: 1,
    restitution: 0.6,
    timeScale: 1,
    minSplitSize: 10,
    deviceGravity: false,
    pixelResolution: 8,
    iGiveUp: false,
    iStink: false,
    iUnsee: false,
    isPaused: false,
    color1: '#ff0000',
    color2: '#0000ff',
    gradientType: 'linear',
    betaFeatures: false,
    waterSize: 10,
    staticRotationStep: 1,
  });

  const handleClear = () => {
    setClearTrigger(prev => prev + 1);
  };

  // Server state / freeze listener
  useEffect(() => {
    const unsub = onSnapshot(doc(db, 'system', 'serverState'), snap => {
      if (snap.exists()) {
        const d = snap.data();
        if (d.isFrozen) {
          setIsFrozen(true);
          setFrozenMessage(d.message || 'Server Temporarily Shutdown. Please wait a few minutes, then try again.');
        } else {
          setIsFrozen(false);
          setFrozenMessage('');
        }
        if (d.adminUids) setAdminUids(d.adminUids);
      } else {
        setIsFrozen(false);
      }
    }, err => console.error(err));
    return () => unsub();
  }, []);

  // Admin uid registration
  useEffect(() => {
    if (user && user.email === 'alistevemail12yt@gmail.com') {
      if (!adminUids.includes(user.uid)) {
        setDoc(doc(db, 'system', 'serverState'), { adminUids: [...adminUids, user.uid] }, { merge: true })
          .catch(err => console.error('Could not add to admin list', err));
      }
    }
  }, [user, adminUids]);

  // Moderation and progress listeners
  useEffect(() => {
    let unSub1: any, unSub2: any;
    if (user) {
      unSub1 = onSnapshot(doc(db, 'userModeration', user.uid), snap => {
        if (snap.exists()) setUserModStatus(snap.data());
      });
      unSub2 = onSnapshot(doc(db, 'userProgress', user.uid), snap => {
        if (snap.exists()) setUserProgress(snap.data());
      });
    } else {
      setUserModStatus(null);
      setUserProgress(null);
    }
    return () => {
      if (unSub1) unSub1();
      if (unSub2) unSub2();
    };
  }, [user]);

  // Admin freeze toggle shortcut (Ctrl+Shift+F)
  useEffect(() => {
    const handleKey = (e: KeyboardEvent) => {
      if (e.ctrlKey && e.shiftKey && e.code === 'KeyF' && user && user.email === 'alistevemail12yt@gmail.com') {
        const nextState = !isFrozen;
        setDoc(doc(db, 'system', 'serverState'), {
          isFrozen: nextState,
          message: nextState ? 'Server Temporarily Shutdown. Please wait a few minutes, then try again.' : ''
        }, { merge: true }).catch(err => console.error('Failed to freeze server', err));
      }
    };
    window.addEventListener('keydown', handleKey);
    return () => window.removeEventListener('keydown', handleKey);
  }, [user, isFrozen]);

  useEffect(() => {
    if (!settings.iStink) return;
    const clickHandler = (e: MouseEvent) => {
      if (e.target instanceof HTMLElement) {
        const target = e.target;
        if (target.tagName !== 'BODY' && target.tagName !== 'HTML' && target.tagName !== 'CANVAS') {
          target.style.transition = 'all 0.5s ease-out';
          target.style.opacity = '0';
          target.style.pointerEvents = 'none';
          setTimeout(() => {
            try {
              target.style.display = 'none';
            } catch (err) {}
          }, 500);
        }
      }
    };
    window.addEventListener('mousedown', clickHandler, true);
    return () => window.removeEventListener('mousedown', clickHandler, true);
  }, [settings.iStink]);

  useEffect(() => {
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.target instanceof HTMLInputElement || e.target instanceof HTMLTextAreaElement) {
        return;
      }
      if (e.code === 'Space') {
        e.preventDefault();
        setSettings(prev => ({ ...prev, isPaused: !prev.isPaused }));
      }
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, []);

  const z = (str: string, enabled: boolean) => {
    if (!enabled) return str;
    const zalgoChars = ['\u030d', '\u030e', '\u0304', '\u0305', '\u033f', '\u0311', '\u0306', '\u0310', '\u0352', '\u037a', '\u0338'];
    return str.split('').map(char => {
      if (char === ' ') return char;
      let res = char;
      for (let i = 0; i < 3; i++) res += zalgoChars[Math.floor(Math.random() * zalgoChars.length)];
      return res;
    }).join('');
  };

  const isPortableOffline = typeof window !== 'undefined' && window.location.href.includes('-no-online');
  const isPortable = typeof window !== 'undefined' && (window.location.protocol === 'file:' || window.location.href.includes('portable'));

  return (
    <div className="relative w-full h-screen overflow-hidden text-slate-100">
      {/* Ban Screen */}
      {userModStatus?.isBanned && (
        <div className="absolute inset-0 z-[99999] bg-slate-950 flex flex-col items-center justify-center p-6 text-center select-none">
          <h1 className="text-5xl font-bold text-red-600 mb-4 tracking-tighter">BANNED FROM SERVER</h1>
          <p className="text-2xl text-slate-300 font-medium max-w-lg mb-2">You have been banned.</p>
          {userModStatus.banReason && (
            <p className="text-lg text-slate-500">Reason: {userModStatus.banReason}</p>
          )}
        </div>
      )}

      {/* Freeze Screen */}
      {isFrozen && user?.email !== 'alistevemail12yt@gmail.com' && (
        <div className="absolute inset-0 z-[9999] bg-slate-900 flex flex-col items-center justify-center p-6 text-center select-none">
          <h1 className="text-4xl font-bold text-red-500 mb-4 tracking-tighter">Error code: 524</h1>
          <p className="text-xl text-slate-300 font-medium max-w-lg">{frozenMessage}</p>
        </div>
      )}

      {/* Warnings */}
      {userModStatus?.warnings && userModStatus.warnings.length > 0 && !userModStatus.isBanned && (
        <div className="absolute inset-x-0 top-0 z-[9000] p-4 flex flex-col items-center pointer-events-none">
          {userModStatus.warnings.map((warn: string, idx: number) => (
            <div key={idx} className="bg-orange-500 text-white font-bold px-6 py-3 rounded-lg shadow-xl mb-2 pointer-events-auto flex items-center justify-between gap-4">
              <span>WARNING: {warn}</span>
              <button
                onClick={() => {
                  const nextWarnings = [...userModStatus.warnings];
                  nextWarnings.splice(idx, 1);
                  if (user) {
                    setDoc(doc(db, 'userModeration', user.uid), { warnings: nextWarnings }, { merge: true });
                  }
                }}
                className="bg-black/20 hover:bg-black/40 p-2 rounded text-xs"
              >
                Dismiss
              </button>
            </div>
          ))}
        </div>
      )}

      {/* Background/Game Layer */}
      <PhysicsGame 
        ref={physicsGameRef}
        currentTool={currentTool} 
        renderMode={renderMode} 
        clearTrigger={clearTrigger}
        onObjectCountChange={setObjectCount}
        settings={settings}
        customImage={customImage}
      />

      {/* UI Overlay */}
      <div className="absolute top-0 left-0 w-full pointer-events-none p-4 md:p-6 z-10">
        <ControlPanel
          currentTool={currentTool}
          setTool={setCurrentTool}
          renderMode={renderMode}
          setMode={setRenderMode}
          onClear={handleClear}
          objectCount={objectCount}
          settings={settings}
          setSettings={setSettings}
          customImage={customImage}
          setCustomImage={setCustomImage}
          onBrowse={() => setIsBrowseOpen(true)}
          userProgress={userProgress}
        />
      </div>

      {/* Online Contraptions Browser Modal */}
      <AuthBrowser
        isVisible={isBrowseOpen}
        onClose={() => setIsBrowseOpen(false)}
        onLoadContraption={(data: string) => {
          physicsGameRef.current?.loadContraption(data);
        }}
        getContraptionData={() => {
          return physicsGameRef.current?.getContraptionData() || '[]';
        }}
      />

      {/* Footer / Version Badge */}
      <div className="absolute bottom-4 left-4 text-xs text-slate-500 pointer-events-none select-none z-0 whitespace-nowrap flex flex-col gap-1">
        <p>{z('Left Click: Use Tool | Drag: Move Objects', settings.iUnsee)}</p>
        <p className="text-[10px] text-slate-600">
          v2.1.1 - The Multishare Update {isPortableOffline ? '(Portable Offline)' : (isPortable ? '(Portable)' : '')}
        </p>
      </div>
    </div>
  );
};

export default App;