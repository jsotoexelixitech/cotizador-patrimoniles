import { motion } from 'motion/react';

export function ToggleSwitch({ checked, onChange, label, description }: {
  checked: boolean; onChange: (v: boolean) => void; label: string; description?: string;
}) {
  return (
    <div className={`lm-panel p-5 flex items-center justify-between gap-5 transition-colors ${checked ? '!border-[#0F1A5A] !bg-[#F7F9FF]' : ''}`}>
      <div className="flex-1 min-w-0">
        <p className="font-semibold text-[1rem] text-[#0B1235]">{label}</p>
        {description && <p className="mt-1 text-[0.88rem] leading-relaxed text-slate-500">{description}</p>}
      </div>
      <button type="button" role="switch" aria-checked={checked} aria-label={label} onClick={() => onChange(!checked)}
        className={`relative flex-shrink-0 w-[52px] h-[30px] rounded-full cursor-pointer transition-colors duration-300 flex items-center px-[3px] ${checked ? 'bg-[#0F1A5A] justify-end' : 'bg-[#8A90AB] justify-start'}`}>
        <motion.span layout transition={{ type: 'spring', stiffness: 600, damping: 34 }} className="w-6 h-6 bg-white rounded-full shadow-md block" />
      </button>
    </div>
  );
}
