import React, { useEffect, useRef, useState } from 'react';
import { Hand, X } from 'lucide-react';
import type {
  CityResident,
  CityResidentSocialActionId,
  CityResidentSocialTone,
  PetAppearance,
  TimeOfDay,
} from '../types/game';
import {
  getRelationshipTierLabel,
  getResidentPersonality,
  isSocialActionUnlockedForRelationship,
  RESIDENT_SOCIAL_ACTIONS,
} from '../services/cityResidents';
import {
  drawPetCharacter,
  drawPetResident,
  type PetMoodEmotion,
} from '../world/canvasRenderer';
import { useMenuOpenGuard } from '../hooks/useMenuOpenGuard';

interface StreetEncounterModalProps {
  isOpen: boolean;
  resident: CityResident | null;
  petName: string;
  petAppearance: PetAppearance;
  moodEmotion?: PetMoodEmotion;
  timeOfDay?: TimeOfDay;
  onClose: (reason: 'manual' | 'bored_or_idle') => void;
  onGreet: (residentId: string) => {
    ok: boolean;
    speechLine: string;
    firstContact: boolean;
    inCooldown?: boolean;
    insistedPenalized?: boolean;
    message?: string;
  };
  onSocialAction: (
    residentId: string,
    actionId: CityResidentSocialActionId
  ) => {
    ok: boolean;
    message: string;
    speechLine: string;
    tone: CityResidentSocialTone;
    inCooldown?: boolean;
    insistedPenalized?: boolean;
  };
}

const TONE_TABS: Array<{
  id: CityResidentSocialTone;
  label: string;
  emoji: string;
  activeCls: string;
}> = [
  { id: 'talk', label: 'Conversar', emoji: '💬', activeCls: 'bg-emerald-700 text-white' },
  { id: 'compliment', label: 'Elogiar', emoji: '🌟', activeCls: 'bg-sky-700 text-white' },
  { id: 'funny', label: 'Piada', emoji: '😂', activeCls: 'bg-amber-600 text-white' },
  { id: 'romantic', label: 'Paquera', emoji: '💘', activeCls: 'bg-pink-600 text-white' },
  { id: 'hostile', label: 'Rude', emoji: '💢', activeCls: 'bg-rose-700 text-white' },
];

const IDLE_LEAVE_MS = 22_000;

export const StreetEncounterModal: React.FC<StreetEncounterModalProps> = ({
  isOpen,
  resident,
  petName,
  petAppearance,
  moodEmotion = 'neutro',
  timeOfDay = 'day',
  onClose,
  onGreet,
  onSocialAction,
}) => {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const [socialTone, setSocialTone] = useState<CityResidentSocialTone>('talk');
  const [speechBubble, setSpeechBubble] = useState<string | null>(null);
  const [feedbackBanner, setFeedbackBanner] = useState<{
    text: string;
    tone: 'ok' | 'warn';
  } | null>(null);
  const [leavingNotice, setLeavingNotice] = useState<string | null>(null);
  const lastActivityAtRef = useRef<number>(Date.now());
  const actionsTakenRef = useRef<number>(0);
  const leavingStartedRef = useRef<boolean>(false);

  const { guard } = useMenuOpenGuard(isOpen && Boolean(resident), 650, resident?.id ?? null);

  useEffect(() => {
    if (!isOpen || !resident) return;
    lastActivityAtRef.current = Date.now();
    actionsTakenRef.current = 0;
    leavingStartedRef.current = false;
    setSocialTone('talk');
    setSpeechBubble(null);
    setFeedbackBanner(null);
    setLeavingNotice(null);
  }, [isOpen, resident?.id]);

  // Auto-leave if idle too long or conversation gets saturated
  useEffect(() => {
    if (!isOpen || !resident) return;
    const interval = window.setInterval(() => {
      if (leavingStartedRef.current) return;
      if (Date.now() - lastActivityAtRef.current >= IDLE_LEAVE_MS) {
        leavingStartedRef.current = true;
        const byeLine = 'Preciso ir andando agora, a gente se vê pelo bairro!';
        setLeavingNotice(byeLine);
        setSpeechBubble(byeLine);
        window.setTimeout(() => {
          onClose('bored_or_idle');
        }, 1450);
      }
    }, 1000);
    return () => window.clearInterval(interval);
  }, [isOpen, resident, onClose]);

  // Draw exclusive 2D Street / Sidewalk Mini-Scene
  useEffect(() => {
    if (!isOpen || !resident) return;
    let rafId = 0;

    const render = (now: number) => {
      const canvas = canvasRef.current;
      if (canvas) {
        const rect = canvas.getBoundingClientRect();
        const dpr = window.devicePixelRatio || 1;
        const w = Math.max(1, Math.round(rect.width * dpr));
        const h = Math.max(1, Math.round(rect.height * dpr));
        if (canvas.width !== w || canvas.height !== h) {
          canvas.width = w;
          canvas.height = h;
        }
        const ctx = canvas.getContext('2d');
        if (ctx) {
          const vw = rect.width;
          const vh = rect.height;
          const timeSec = now / 1000;
          const isNight = timeOfDay === 'night';
          const isDusk = timeOfDay === 'dusk';

          ctx.save();
          ctx.scale(dpr, dpr);

          // Sky
          const skyGrad = ctx.createLinearGradient(0, 0, 0, vh * 0.45);
          if (isNight) {
            skyGrad.addColorStop(0, '#0F172A');
            skyGrad.addColorStop(1, '#1E293B');
          } else if (isDusk) {
            skyGrad.addColorStop(0, '#FB923C');
            skyGrad.addColorStop(1, '#FDE68A');
          } else {
            skyGrad.addColorStop(0, '#7DD3FC');
            skyGrad.addColorStop(1, '#E0F2FE');
          }
          ctx.fillStyle = skyGrad;
          ctx.fillRect(0, 0, vw, vh * 0.45);

          // Distant grass strip + low picket fence
          ctx.fillStyle = isNight ? '#1E3A2F' : '#84CA67';
          ctx.fillRect(0, vh * 0.34, vw, vh * 0.14);

          ctx.fillStyle = '#FAF7F2';
          ctx.strokeStyle = '#C9B99F';
          ctx.lineWidth = 1.2;
          for (let fx = 12; fx < vw; fx += 26) {
            ctx.beginPath();
            ctx.roundRect(fx, vh * 0.27, 10, vh * 0.12, 3);
            ctx.fill();
            ctx.stroke();
          }
          ctx.fillStyle = '#E8DFCF';
          ctx.fillRect(0, vh * 0.32, vw, 4);

          // Sidewalk
          ctx.fillStyle = isNight ? '#94A3B8' : '#E8DFCF';
          ctx.fillRect(0, vh * 0.44, vw, vh * 0.34);
          ctx.strokeStyle = 'rgba(130, 114, 94, 0.28)';
          ctx.lineWidth = 1.4;
          for (let sx = 0; sx < vw; sx += 54) {
            ctx.beginPath();
            ctx.moveTo(sx, vh * 0.44);
            ctx.lineTo(sx - 18, vh * 0.78);
            ctx.stroke();
          }

          // Curb + Asphalt street
          ctx.fillStyle = '#CBD5E1';
          ctx.fillRect(0, vh * 0.76, vw, 8);
          ctx.fillStyle = '#475569';
          ctx.fillRect(0, vh * 0.8, vw, vh * 0.2);
          ctx.strokeStyle = '#FACC15';
          ctx.lineWidth = 3;
          ctx.setLineDash([18, 16]);
          ctx.beginPath();
          ctx.moveTo(0, vh * 0.9);
          ctx.lineTo(vw, vh * 0.9);
          ctx.stroke();
          ctx.setLineDash([]);

          // Streetlamp on the left
          const lx = vw * 0.16;
          const ly = vh * 0.47;
          ctx.fillStyle = '#334155';
          ctx.fillRect(lx - 3, ly - 58, 6, 58);
          ctx.fillStyle = isNight || isDusk ? '#FEF08A' : '#E0F2FE';
          ctx.strokeStyle = '#1E293B';
          ctx.lineWidth = 1.8;
          ctx.beginPath();
          ctx.arc(lx, ly - 62, 8, 0, Math.PI * 2);
          ctx.fill();
          ctx.stroke();
          if (isNight || isDusk) {
            const glow = ctx.createRadialGradient(lx, ly - 62, 2, lx, ly - 62, 52);
            glow.addColorStop(0, 'rgba(254, 240, 138, 0.45)');
            glow.addColorStop(1, 'rgba(254, 240, 138, 0)');
            ctx.fillStyle = glow;
            ctx.beginPath();
            ctx.arc(lx, ly - 62, 52, 0, Math.PI * 2);
            ctx.fill();
          }

          // Tree on right
          const tx = vw * 0.85;
          const ty = vh * 0.44;
          ctx.fillStyle = '#78350F';
          ctx.fillRect(tx - 6, ty - 26, 12, 28);
          ctx.fillStyle = isNight ? '#14532D' : '#16A34A';
          ctx.beginPath();
          ctx.arc(tx, ty - 42, 24, 0, Math.PI * 2);
          ctx.arc(tx - 15, ty - 30, 16, 0, Math.PI * 2);
          ctx.arc(tx + 15, ty - 30, 16, 0, Math.PI * 2);
          ctx.fill();

          // Player Pet (left-center) facing neighbor
          const petX = vw * 0.37;
          const petY = vh * 0.62;
          drawPetCharacter({
            ctx,
            x: petX,
            y: petY,
            appearance: petAppearance,
            timeSec,
            scale: 1.24,
            isHappyEyes: moodEmotion === 'feliz',
            moodEmotion,
            isBlinking: timeSec % 4.1 > 3.95,
            lookX: 0.75,
            lookY: 0.1,
          });

          // Neighbor Pet (right-center) facing player
          const resX = vw * 0.63;
          const resY = vh * 0.62;
          drawPetResident({
            ctx,
            x: resX,
            y: resY,
            appearance: resident.appearance,
            isVendorOnDuty: false,
            timeSec,
            scale: 1.24,
            isHighlighted: true,
            highlightColor: '#059669',
            lookX: -0.75,
            lookY: 0.1,
          });

          ctx.restore();
        }
      }
      rafId = window.requestAnimationFrame(render);
    };

    rafId = window.requestAnimationFrame(render);
    return () => window.cancelAnimationFrame(rafId);
  }, [isOpen, resident, petAppearance, moodEmotion, timeOfDay]);

  if (!isOpen || !resident) return null;

  const isMet = resident.hasMet;
  const personality = getResidentPersonality(resident);
  const actionsForTone = RESIDENT_SOCIAL_ACTIONS.filter(
    (a) => a.tone === socialTone && isSocialActionUnlockedForRelationship(resident, a)
  );

  const registerActivityAndCheckLeave = (cooldownOrHeavy: boolean) => {
    lastActivityAtRef.current = Date.now();
    actionsTakenRef.current += 1;
    if ((cooldownOrHeavy || actionsTakenRef.current >= 8) && !leavingStartedRef.current) {
      leavingStartedRef.current = true;
      const line = cooldownOrHeavy
        ? 'Bom papo! Mas preciso seguir meu caminho agora, até logo!'
        : 'Olha a hora! Preciso voltar para os meus afazeres, até mais!';
      setLeavingNotice(line);
      window.setTimeout(() => {
        onClose('bored_or_idle');
      }, 1500);
    }
  };

  const handleGreetClick = () => {
    if (leavingStartedRef.current) return;
    const res = onGreet(resident.id);
    setSpeechBubble(res.speechLine);
    if (res.inCooldown) {
      setFeedbackBanner({
        text: res.insistedPenalized
          ? res.message ?? `${resident.name} se irritou com a insistência!`
          : `${resident.name} acenou rápido e pediu um tempo.`,
        tone: 'warn',
      });
      registerActivityAndCheckLeave(Boolean(res.insistedPenalized));
      return;
    }
    setFeedbackBanner({
      text: res.firstContact
        ? `✨ Primeiro contato na calçada! Identidade revelada.`
        : `👋 Você e ${petName} cumprimentaram ${resident.name} na rua!`,
      tone: 'ok',
    });
    registerActivityAndCheckLeave(false);
  };

  const handleSocialClick = (actionId: CityResidentSocialActionId) => {
    if (leavingStartedRef.current) return;
    const res = onSocialAction(resident.id, actionId);
    setSpeechBubble(res.speechLine);
    setFeedbackBanner({
      text: res.message,
      tone: res.ok && res.tone !== 'hostile' ? 'ok' : 'warn',
    });
    registerActivityAndCheckLeave(Boolean(res.insistedPenalized));
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center p-2.5 sm:p-5 bg-[#1B1612]/65 backdrop-blur-xs"
      role="dialog"
      aria-modal="true"
      aria-label={isMet ? `Encontro na Rua com ${resident.name}` : 'Encontro na Rua'}
      onClick={guard((e) => {
        if (e.target === e.currentTarget) onClose('manual');
      })}
    >
      <div className="w-full max-w-md max-h-[90dvh] bg-[#FAF7F2] border-2 border-[#DFD5C5] rounded-3xl shadow-2xl flex flex-col overflow-hidden">
        <div className="px-4 py-3 bg-[#F5EFE6] border-b border-[#E5DDD0] flex items-center justify-between gap-2 shrink-0">
          <div className="min-w-0">
            <div className="flex items-center gap-1.5 flex-wrap">
              <span className="text-xs font-bold uppercase tracking-wider text-emerald-800">
                🚶 Encontro na Calçada
              </span>
              {isMet && (
                <span className="px-1.5 py-0.5 rounded bg-[#EFE8DC] text-[#4C4239] text-[10px] font-bold">
                  {personality.emoji} {personality.label}
                </span>
              )}
            </div>
            <h2 className="font-display font-bold text-base text-[#2B2520] truncate">
              {isMet ? resident.name : '?????'} ·{' '}
              <span className="text-xs font-semibold text-[#5C5044]">
                {isMet ? getRelationshipTierLabel(resident) : 'Vizinho da Rua'}
              </span>
            </h2>
          </div>
          <button
            type="button"
            onClick={guard(() => onClose('manual'))}
            aria-label="Despedir e fechar"
            className="p-1.5 rounded-xl text-[#6C6054] hover:text-[#2B2520] hover:bg-[#E5DDD0] cursor-pointer shrink-0"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {/* Exclusive 2D Street Scene Canvas */}
        <div className="relative h-44 sm:h-48 w-full border-b border-[#DFD5C5] shrink-0 overflow-hidden">
          <canvas ref={canvasRef} className="w-full h-full block" />
          <div className="pointer-events-none absolute bottom-2 left-3 px-2 py-0.5 rounded-lg bg-[#2B2520]/80 text-[#FAF7F2] text-[10px] font-bold">
            {petName}
          </div>
          <div className="pointer-events-none absolute bottom-2 right-3 px-2 py-0.5 rounded-lg bg-emerald-800/85 text-white text-[10px] font-bold">
            {isMet ? resident.name : '?????'}
          </div>
        </div>

        <div className="flex-1 overflow-y-auto p-4 space-y-2.5">
          {leavingNotice && (
            <div className="p-2.5 rounded-2xl bg-amber-100 border border-amber-300 text-amber-950 text-xs font-bold text-center">
              🚶 {resident.hasMet ? resident.name : 'O vizinho'} se despediu: “{leavingNotice}”
            </div>
          )}

          {speechBubble && (
            <div className="p-2.5 rounded-2xl bg-white border border-[#DFD5C5] text-xs text-[#2B2520] leading-snug">
              <span className="font-bold text-emerald-800">
                {isMet ? resident.name : 'Vizinho'}:{' '}
              </span>
              “{speechBubble}”
            </div>
          )}

          {feedbackBanner && (
            <div
              className={`px-3 py-1.5 rounded-xl text-[11px] font-bold border ${
                feedbackBanner.tone === 'ok'
                  ? 'bg-emerald-50 border-emerald-200 text-emerald-800'
                  : 'bg-amber-50 border-amber-300 text-amber-900'
              }`}
            >
              {feedbackBanner.text}
            </div>
          )}

          {!isMet ? (
            <button
              type="button"
              onClick={guard(handleGreetClick)}
              className="w-full py-2.5 px-4 rounded-xl bg-emerald-700 hover:bg-emerald-800 text-white text-xs font-bold shadow-xs cursor-pointer flex items-center justify-center gap-2"
            >
              <Hand className="w-4 h-4" />
              👋 Cumprimentar na Rua
            </button>
          ) : (
            <div className="space-y-2">
              <button
                type="button"
                onClick={guard(handleGreetClick)}
                className="w-full py-2 px-3 rounded-xl bg-emerald-700 hover:bg-emerald-800 text-white text-xs font-bold cursor-pointer"
              >
                👋 Cumprimentar
              </button>

              <div className="grid grid-cols-3 sm:grid-cols-5 gap-1">
                {TONE_TABS.map((tab) => (
                  <button
                    key={tab.id}
                    type="button"
                    onClick={guard(() => setSocialTone(tab.id))}
                    className={`px-2 py-1.5 rounded-xl text-[10.5px] font-bold transition-colors cursor-pointer truncate ${
                      socialTone === tab.id
                        ? tab.activeCls
                        : 'bg-[#EFE8DC] text-[#4C4239] hover:bg-[#E5DDD0]'
                    }`}
                  >
                    {tab.emoji} {tab.label}
                  </button>
                ))}
              </div>

              <div className="grid grid-cols-1 gap-1.5">
                {actionsForTone.length === 0 ? (
                  <div className="px-3 py-2.5 rounded-xl bg-[#FAF7F2] border border-[#E5DDD0] text-[11px] text-[#6C6054]">
                    O clima atual entre vocês não favorece essa abordagem agora.
                  </div>
                ) : (
                  actionsForTone.map((act) => (
                    <button
                      key={act.id}
                      type="button"
                      onClick={guard(() => handleSocialClick(act.id))}
                      className="w-full px-3 py-2 rounded-xl border border-[#DFD5C5] bg-white hover:bg-[#EFE8DC] text-left transition-colors cursor-pointer"
                    >
                      <div className="text-xs font-bold text-[#2B2520]">
                        {act.emoji} {act.label}
                      </div>
                      <div className="text-[10px] text-[#6C6054] truncate">
                        {act.description}
                      </div>
                    </button>
                  ))
                )}
              </div>
            </div>
          )}

          <button
            type="button"
            onClick={guard(() => onClose('manual'))}
            className="w-full py-2 rounded-xl bg-[#EFE8DC] hover:bg-[#E5DDD0] text-[#3D352E] text-xs font-bold cursor-pointer"
          >
            👋 Despedir-se e Continuar
          </button>
        </div>
      </div>
    </div>
  );
};
