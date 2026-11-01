import { useRef, useState } from 'react';
import { DesignStudio } from './studio/DesignStudio';
import { storageBoxStudioModule } from './generators/storage-box/studio';
import { storageOrganiserStudioModule } from './generators/storage-organiser/studio';
import type { Draft } from './designs/types';
import type { BoxParameters } from './generators/storage-box/parameters';
import type { OrganiserParameters } from './generators/storage-organiser/parameters';
import './App.css';

export default function App() {
  const drafts = useRef<{ box?: Draft<BoxParameters>; organiser?: Draft<OrganiserParameters> }>({});
  const [generator, setGenerator] = useState(() => {
    try { return localStorage.getItem('formbox.active-generator.v1') === 'storage-organiser' ? 'storage-organiser' : 'storage-box'; }
    catch { return 'storage-box'; }
  });
  const choices = [{ id: 'storage-box', label: 'Storage Box' }, { id: 'storage-organiser', label: 'Storage Organiser' }];
  const navigate = (id: string) => {
    setGenerator(id);
    try { localStorage.setItem('formbox.active-generator.v1', id); } catch { /* Selection still works for this session. */ }
  };
  return generator === 'storage-organiser'
    ? <DesignStudio module={storageOrganiserStudioModule} initialDraft={drafts.current.organiser} navigation={{ choices, onChange: (id, draft) => { drafts.current.organiser = draft; navigate(id); } }} />
    : <DesignStudio module={storageBoxStudioModule} initialDraft={drafts.current.box} navigation={{ choices, onChange: (id, draft) => { drafts.current.box = draft; navigate(id); } }} />;
}
