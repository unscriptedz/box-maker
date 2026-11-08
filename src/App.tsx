import { useRef, useState } from 'react';
import { DesignStudio } from './studio/DesignStudio';
import { boxStudioModule } from './generators/box/studio';
import type { Draft } from './designs/types';
import type { AnyStudioModule, StudioWorkspace } from './studio/workspace';
import './App.css';

/** The step-by-step box maker is the only design type. It reads the old
 * libraries and drafts but never writes the old keys, including
 * formbox.active-generator.v1. */
const modules: readonly AnyStudioModule[] = [boxStudioModule];

export default function App() {
  // In-memory drafts survive reopening a design even when browser storage cannot be written.
  const drafts = useRef<Record<string, Draft<unknown>>>({});
  const [active, setActive] = useState<{ id: string; toast?: string }>(() => ({ id: modules[0].generator.id }));
  const workspace: StudioWorkspace = {
    modules,
    draftFor: (id) => drafts.current[id] ?? modules.find((module) => module.generator.id === id)?.storage.loadDraft() ?? null,
    open: (current, id, arrival) => {
      drafts.current[active.id] = current;
      if (arrival) drafts.current[id] = arrival.draft;
      setActive({ id, toast: arrival?.toast });
    },
  };
  const module = modules.find(({ generator }) => generator.id === active.id) ?? modules[0];
  return <DesignStudio module={module} workspace={workspace} initialDraft={drafts.current[module.generator.id]} initialToast={active.toast} />;
}
