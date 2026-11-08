import { useRef, useState } from 'react';
import { DesignStudio } from './studio/DesignStudio';
import { storageBoxStudioModule } from './generators/storage-box/studio';
import { storageOrganiserStudioModule } from './generators/storage-organiser/studio';
import { nameOrganiserStudioModule } from './generators/name-organiser/studio';
import { boxStudioModule } from './generators/box/studio';
import type { Draft } from './designs/types';
import type { AnyStudioModule, StudioWorkspace } from './studio/workspace';
import './App.css';

const legacyModules: readonly AnyStudioModule[] = [storageBoxStudioModule, storageOrganiserStudioModule, nameOrganiserStudioModule];
// The step-by-step box maker opens at /?box until it replaces the old studio.
const modules: readonly AnyStudioModule[] = new URLSearchParams(window.location.search).has('box') ? [boxStudioModule] : legacyModules;
/** Only the old studio remembers its design type; the box studio never writes old keys. */
const legacyStudio = modules === legacyModules;

export default function App() {
  // In-memory drafts survive switching even when browser storage cannot be written.
  const drafts = useRef<Record<string, Draft<unknown>>>({});
  const [active, setActive] = useState<{ id: string; toast?: string }>(() => {
    if (!legacyStudio) return { id: modules[0].generator.id };
    try {
      const stored = localStorage.getItem('formbox.active-generator.v1');
      return { id: modules.some(({ generator }) => generator.id === stored) ? stored! : 'storage-box' };
    }
    catch { return { id: 'storage-box' }; }
  });
  const workspace: StudioWorkspace = {
    modules,
    draftFor: (id) => drafts.current[id] ?? modules.find((module) => module.generator.id === id)?.storage.loadDraft() ?? null,
    open: (current, id, arrival) => {
      drafts.current[active.id] = current;
      if (arrival) drafts.current[id] = arrival.draft;
      setActive({ id, toast: arrival?.toast });
      if (legacyStudio) try { localStorage.setItem('formbox.active-generator.v1', id); } catch { /* Selection still works for this session. */ }
    },
  };
  const module = modules.find(({ generator }) => generator.id === active.id) ?? modules[0];
  return <DesignStudio module={module} workspace={workspace} initialDraft={drafts.current[module.generator.id]} initialToast={active.toast} />;
}
