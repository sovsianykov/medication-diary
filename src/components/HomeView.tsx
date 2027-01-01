import { usePreferences } from "../lib/ui/PreferencesContext";
import { WellbeingSection } from "./WellbeingSection";

export function HomeView({ onSave, onSkip }: {
  onSave: (input: { score: number; note: string | null }) => Promise<void>;
  onSkip: () => void;
}) {
  const { copy } = usePreferences();
  return <section aria-labelledby="home-heading">
    <h1 id="home-heading" className="home-title">{copy.home}</h1>
    <svg className="home-logo" viewBox="0 0 220 220" aria-hidden="true">
      <g className="logo-ring"><circle cx="110" cy="110" r="100" fill="none" stroke="currentColor" strokeWidth="2" strokeDasharray="18 12 3 12" /></g>
      <g className="logo-ring reverse"><circle cx="110" cy="110" r="87" fill="none" stroke="currentColor" strokeWidth="1.5" strokeDasharray="8 14" /></g>
      <g className="logo-heart"><path d="M110 166 C95 152 51 126 51 91 C51 61 87 49 110 75 C133 49 169 61 169 91 C169 126 125 152 110 166Z" fill="var(--accent)" />
        <path className="logo-pulse" d="M55 111 H83 L93 95 L103 128 L115 83 L126 111 H165" fill="none" stroke="white" strokeWidth="5" strokeLinecap="round" strokeLinejoin="round" /></g>
    </svg>
    <WellbeingSection onSave={onSave} onSkip={onSkip} />
  </section>;
}
