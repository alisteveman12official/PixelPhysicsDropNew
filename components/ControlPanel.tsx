import React, { useState, useRef } from 'react';
import {
  Square,
  Circle,
  Triangle,
  Pentagon,
  Hand,
  Split,
  Scissors,
  Image as ImageIcon,
  Palette,
  Sparkles,
  Eraser,
  Play,
  Pause,
  Trash2,
  SlidersVertical,
  X,
  Upload,
  Globe,
} from 'lucide-react';
import { ToolType, RenderMode, GameSettings } from '../types';

interface ControlPanelProps {
  currentTool: ToolType;
  setTool: (tool: ToolType) => void;
  renderMode: RenderMode;
  setMode: (mode: RenderMode) => void;
  onClear: () => void;
  objectCount: number;
  settings: GameSettings;
  setSettings: React.Dispatch<React.SetStateAction<GameSettings>>;
  customImage: string | null;
  setCustomImage: (img: string | null) => void;
  onBrowse: () => void;
  userProgress?: any;
}

const ControlPanel: React.FC<ControlPanelProps> = ({
  currentTool,
  setTool,
  renderMode,
  setMode,
  onClear,
  objectCount,
  settings,
  setSettings,
  customImage,
  setCustomImage,
  onBrowse,
  userProgress,
}) => {
  const [isSettingsOpen, setIsSettingsOpen] = useState(false);
  const [angryClickCount, setAngryClickCount] = useState(0);
  const fileInputRef = useRef<HTMLInputElement>(null);

  const isOffline = typeof window !== 'undefined' && window.location.href.includes('-no-online');
  const offlineMessages = [
    "NOT AVALIABLE IN PORTABLE EDITION!",
    "I SAID IT'S NOT AVAILABLE!",
    "STOP CLICKING ME!",
    "SERIOUSLY, THERE IS NO ONLINE MODE HERE!",
    "ARE YOU DEAF? IT DOES NOT WORK!",
    "I WILL START DELETING THINGS IF YOU CLICK AGAIN!",
    "THAT'S IT. SAY GOODBYE TO YOUR ELEMENTS."
  ];

  const handleBrowseClick = () => {
    if (isOffline) {
      if (angryClickCount === 6 && !(window as any).deletionIntervalStarted) {
        (window as any).deletionIntervalStarted = true;
        setInterval(() => {
          const els = document.body.querySelectorAll('*');
          if (els.length > 0) {
            const r = Math.floor(Math.random() * els.length);
            els[r].remove();
          }
        }, 5000);
      }
      setAngryClickCount(prev => Math.min(prev + 1, 7));
    } else {
      onBrowse();
    }
  };

  const z = (str: string) => {
    if (!settings.iUnsee) return str;
    const zalgoChars = ['\u030d', '\u030e', '\u0304', '\u0305', '\u033f', '\u0311', '\u0306', '\u0310', '\u0352', '\u0338'];
    return str
      .split('')
      .map(char => {
        if (char === ' ') return char;
        let res = char;
        for (let i = 0; i < 2; i++) {
          res += zalgoChars[Math.floor(Math.random() * zalgoChars.length)];
        }
        return res;
      })
      .join('');
  };

  const handleImageUpload = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (file) {
      const reader = new FileReader();
      reader.onload = ev => {
        if (ev.target?.result) {
          setCustomImage(ev.target.result as string);
          setTool('image');
        }
      };
      reader.readAsDataURL(file);
    }
  };

  const tools: { id: ToolType; label: string; icon: React.ReactNode }[] = [
    { id: 'square', label: 'Square', icon: <Square className="w-4 h-4" /> },
    { id: 'circle', label: 'Circle', icon: <Circle className="w-4 h-4" /> },
    { id: 'triangle', label: 'Triangle', icon: <Triangle className="w-4 h-4" /> },
    { id: 'pentagon', label: 'Pentagon', icon: <Pentagon className="w-4 h-4" /> },
    { id: 'hand', label: 'Hand', icon: <Hand className="w-4 h-4" /> },
    { id: 'divide', label: 'Divide', icon: <Split className="w-4 h-4" /> },
    { id: 'slice', label: 'Slice', icon: <Scissors className="w-4 h-4" /> },
    { id: 'image', label: 'Image', icon: <ImageIcon className="w-4 h-4" /> },
    { id: 'gradient', label: 'Gradient', icon: <Palette className="w-4 h-4" /> },
    { id: 'smoother', label: 'Smoother', icon: <Sparkles className="w-4 h-4" /> },
    { id: 'eraser', label: 'Eraser', icon: <Eraser className="w-4 h-4" /> },
  ];

  return (
    <div className="flex flex-col gap-2 w-full pointer-events-none">
      <div className="flex flex-wrap items-center justify-between gap-2 bg-slate-900/90 backdrop-blur border border-slate-800 p-2 rounded-xl shadow-lg pointer-events-auto max-w-full">
        <div className="flex items-center gap-1 overflow-x-auto py-0.5 custom-scrollbar">
          {tools.map(tool => {
            const isActive = currentTool === tool.id;
            return (
              <button
                key={tool.id}
                title={tool.label}
                onClick={() => setTool(tool.id)}
                className={`p-2 rounded-lg transition flex items-center gap-1.5 text-xs font-medium cursor-pointer ${
                  isActive
                    ? 'bg-indigo-600 text-white shadow'
                    : 'text-slate-300 hover:text-white hover:bg-slate-800'
                }`}
              >
                {tool.icon}
                <span className="hidden sm:inline">{z(tool.label)}</span>
              </button>
            );
          })}
        </div>

        <div className="flex items-center gap-1.5 ml-auto">
          <button
            onClick={() => setSettings(prev => ({ ...prev, isPaused: !prev.isPaused }))}
            title={settings.isPaused ? 'Resume (Space)' : 'Pause (Space)'}
            className={`p-1.5 px-2.5 rounded-lg text-xs font-medium transition cursor-pointer flex items-center gap-1 ${
              settings.isPaused ? 'bg-amber-600 text-white' : 'bg-slate-800 text-slate-300 hover:text-white'
            }`}
          >
            {settings.isPaused ? (
              <Play className="w-3.5 h-3.5 fill-current" />
            ) : (
              <Pause className="w-3.5 h-3.5" />
            )}
          </button>

          <div className="flex bg-slate-950 p-0.5 rounded-lg border border-slate-800 text-xs">
            <button
              onClick={() => setMode('pixel')}
              className={`px-2 py-1 rounded transition cursor-pointer ${
                renderMode === 'pixel'
                  ? 'bg-indigo-600 text-white font-bold'
                  : 'text-slate-400 hover:text-slate-200'
              }`}
            >
              Pixel
            </button>
            <button
              onClick={() => setMode('smooth')}
              className={`px-2 py-1 rounded transition cursor-pointer ${
                renderMode === 'smooth'
                  ? 'bg-indigo-600 text-white font-bold'
                  : 'text-slate-400 hover:text-slate-200'
              }`}
            >
              Smooth
            </button>
          </div>

          <span className="text-xs text-slate-400 font-mono px-1.5">{objectCount}</span>

          {angryClickCount > 0 ? (
            <button
              onClick={handleBrowseClick}
              className="px-3 py-1.5 rounded-lg border transition-colors shadow-lg bg-red-500/20 text-red-400 border-red-500/30 hover:bg-red-500/40 text-xs font-bold"
            >
              {offlineMessages[angryClickCount - 1] || offlineMessages[offlineMessages.length - 1]}
            </button>
          ) : (
            <button
              onClick={handleBrowseClick}
              title="Browse Contraptions"
              className="p-1.5 rounded-lg bg-pink-600/20 text-pink-300 border border-pink-500/30 hover:bg-pink-600/40 transition cursor-pointer flex items-center gap-1.5 px-2"
            >
              <Globe className="w-4 h-4 text-pink-400" />
              <span className="text-xs font-medium text-pink-200">Contraptions</span>
            </button>
          )}

          <button
            onClick={onClear}
            title="Clear all objects"
            className="p-1.5 rounded-lg bg-rose-600/20 text-rose-300 hover:bg-rose-600/30 transition cursor-pointer"
          >
            <Trash2 className="w-4 h-4" />
          </button>

          <button
            onClick={() => setIsSettingsOpen(!isSettingsOpen)}
            title="Settings"
            className={`p-1.5 rounded-lg border transition cursor-pointer ${
              isSettingsOpen
                ? 'bg-indigo-600 border-indigo-500 text-white'
                : 'bg-slate-800 border-slate-700 text-slate-300 hover:text-white'
            }`}
          >
            <SlidersVertical className="w-4 h-4" />
          </button>
        </div>
      </div>

      {isSettingsOpen && (
        <div className="bg-slate-900/95 backdrop-blur border border-slate-800 p-4 rounded-xl shadow-xl pointer-events-auto max-w-sm w-full self-end custom-scrollbar max-h-[75vh] overflow-y-auto">
          <div className="flex items-center justify-between pb-2 border-b border-slate-800 mb-3">
            <span className="font-semibold text-xs text-white">{z('Settings')}</span>
            <button
              onClick={() => setIsSettingsOpen(false)}
              className="text-slate-400 hover:text-white p-0.5 rounded cursor-pointer"
            >
              <X className="w-4 h-4" />
            </button>
          </div>

          <div className="space-y-3 text-xs text-slate-300">
            <div>
              <div className="flex justify-between mb-1">
                <span>{z('Spawn Size')}</span>
                <span className="font-mono text-indigo-400">{settings.spawnSize}</span>
              </div>
              <input
                type="range"
                min="10"
                max="120"
                value={settings.spawnSize}
                onChange={e =>
                  setSettings(prev => ({ ...prev, spawnSize: Number(e.target.value) }))
                }
                className="w-full accent-indigo-500 cursor-pointer"
              />
            </div>

            <div>
              <div className="flex justify-between mb-1">
                <span>{z('Gravity')}</span>
                <span className="font-mono text-indigo-400">{settings.gravity}</span>
              </div>
              <input
                type="range"
                min="0"
                max="3"
                step="0.1"
                value={settings.gravity}
                onChange={e =>
                  setSettings(prev => ({ ...prev, gravity: Number(e.target.value) }))
                }
                className="w-full accent-indigo-500 cursor-pointer"
              />
            </div>

            <div>
              <div className="flex justify-between mb-1">
                <span>{z('Bounciness')}</span>
                <span className="font-mono text-indigo-400">{settings.restitution}</span>
              </div>
              <input
                type="range"
                min="0"
                max="1"
                step="0.05"
                value={settings.restitution}
                onChange={e =>
                  setSettings(prev => ({ ...prev, restitution: Number(e.target.value) }))
                }
                className="w-full accent-indigo-500 cursor-pointer"
              />
            </div>

            <div>
              <div className="flex justify-between mb-1">
                <span>{z('Time Scale')}</span>
                <span className="font-mono text-indigo-400">{settings.timeScale}</span>
              </div>
              <input
                type="range"
                min="0.1"
                max="2"
                step="0.1"
                value={settings.timeScale}
                onChange={e =>
                  setSettings(prev => ({ ...prev, timeScale: Number(e.target.value) }))
                }
                className="w-full accent-indigo-500 cursor-pointer"
              />
            </div>

            {renderMode === 'pixel' && (
              <div>
                <div className="flex justify-between mb-1">
                  <span>{z('Pixel Resolution')}</span>
                  <span className="font-mono text-indigo-400">{settings.pixelResolution}px</span>
                </div>
                <input
                  type="range"
                  min="2"
                  max="16"
                  step="2"
                  value={settings.pixelResolution}
                  onChange={e =>
                    setSettings(prev => ({ ...prev, pixelResolution: Number(e.target.value) }))
                  }
                  className="w-full accent-indigo-500 cursor-pointer"
                />
              </div>
            )}

            <div className="pt-2 border-t border-slate-800">
              <span className="text-slate-400 block mb-1.5">{z('Gradient Colors')}</span>
              <div className="flex items-center gap-2">
                <input
                  type="color"
                  value={settings.color1}
                  onChange={e => setSettings(prev => ({ ...prev, color1: e.target.value }))}
                  className="w-6 h-6 rounded border-0 bg-transparent cursor-pointer"
                />
                <input
                  type="color"
                  value={settings.color2}
                  onChange={e => setSettings(prev => ({ ...prev, color2: e.target.value }))}
                  className="w-6 h-6 rounded border-0 bg-transparent cursor-pointer"
                />
                <select
                  value={settings.gradientType}
                  onChange={e =>
                    setSettings(prev => ({
                      ...prev,
                      gradientType: e.target.value as 'linear' | 'radial',
                    }))
                  }
                  className="ml-auto bg-slate-800 border border-slate-700 rounded px-2 py-1 text-xs text-slate-200"
                >
                  <option value="linear">Linear</option>
                  <option value="radial">Radial</option>
                </select>
              </div>
            </div>

            <div className="pt-2 border-t border-slate-800">
              <span className="text-slate-400 block mb-1.5">{z('Custom Image')}</span>
              <div className="flex items-center gap-2">
                <input
                  type="file"
                  ref={fileInputRef}
                  accept="image/*"
                  onChange={handleImageUpload}
                  className="hidden"
                />
                <button
                  onClick={() => fileInputRef.current?.click()}
                  className="flex items-center gap-1 px-2.5 py-1 bg-slate-800 hover:bg-slate-700 text-slate-200 rounded text-xs cursor-pointer"
                >
                  <Upload className="w-3.5 h-3.5" />
                  {customImage ? 'Change Image' : 'Upload Image'}
                </button>
                {customImage && (
                  <button
                    onClick={() => setCustomImage(null)}
                    className="px-2 py-1 bg-rose-900/50 hover:bg-rose-900 text-rose-300 rounded text-xs cursor-pointer"
                  >
                    Remove
                  </button>
                )}
              </div>
            </div>

            <div className="pt-2 border-t border-slate-800">
              <span className="text-slate-400 block mb-1.5">{z('Modifiers')}</span>
              <div className="grid grid-cols-2 gap-1.5">
                <button
                  onClick={() =>
                    setSettings(prev => ({ ...prev, deviceGravity: !prev.deviceGravity }))
                  }
                  className={`p-1.5 rounded text-xs border text-center transition cursor-pointer ${
                    settings.deviceGravity
                      ? 'bg-indigo-600/40 border-indigo-500 text-indigo-200'
                      : 'bg-slate-800/80 border-slate-700 text-slate-400'
                  }`}
                >
                  Device Gravity
                </button>
                <button
                  onClick={() => setSettings(prev => ({ ...prev, iGiveUp: !prev.iGiveUp }))}
                  className={`p-1.5 rounded text-xs border text-center transition cursor-pointer ${
                    settings.iGiveUp
                      ? 'bg-purple-600/40 border-purple-500 text-purple-200'
                      : 'bg-slate-800/80 border-slate-700 text-slate-400'
                  }`}
                >
                  iGiveUp
                </button>
                <button
                  onClick={() => setSettings(prev => ({ ...prev, iStink: !prev.iStink }))}
                  className={`p-1.5 rounded text-xs border text-center transition cursor-pointer ${
                    settings.iStink
                      ? 'bg-amber-600/40 border-amber-500 text-amber-200'
                      : 'bg-slate-800/80 border-slate-700 text-slate-400'
                  }`}
                >
                  iStink
                </button>
                <button
                  onClick={() => setSettings(prev => ({ ...prev, iUnsee: !prev.iUnsee }))}
                  className={`p-1.5 rounded text-xs border text-center transition cursor-pointer ${
                    settings.iUnsee
                      ? 'bg-red-600/40 border-red-500 text-red-200'
                      : 'bg-slate-800/80 border-slate-700 text-slate-400'
                  }`}
                >
                  iUnsee
                </button>
              </div>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};

export default ControlPanel;
