import { RotateCcw, Settings2 } from 'lucide-react';
import { Button } from '../../components/ui/Button';
import type { GeneratorEditorProps } from '../../studio/types';
import { CompartmentsPanel } from './CompartmentsPanel';
import { DownloadPanel } from './DownloadPanel';
import { FrontPanel } from './FrontPanel';
import type { Box } from './model';
import { SizePanel } from './SizePanel';
import { BOX_STEPS } from './steps';

/** One panel per step. Every panel stays mounted, so an unfinished entry on
 * another step is kept (and still blocks export) instead of being lost. */
export function BoxEditor(props: GeneratorEditorProps<Box>) {
  const { parameters: box, onChange, onEditStart, onEditEnd, onValidity, invalidFields, reset, onResetDefaults, resetDisabled, error } = props;
  const current = BOX_STEPS.find(({ id }) => id === props.step) ?? BOX_STEPS[0];
  const panel = { box, onChange, onEditStart, onEditEnd, onValidity, invalidFields };
  return <aside className="inspector box-inspector" id="model-settings" aria-label="Box settings" tabIndex={-1}>
    <div className="inspector-heading"><div><Settings2 size={17} aria-hidden="true" /><div><h1>{current.label}</h1></div></div><Button variant="ghost" className="inspector-reset" disabled={resetDisabled} onClick={onResetDefaults} title="Restore the default settings after confirmation"><RotateCcw size={14} aria-hidden="true" />Reset to Defaults</Button></div>
    <div className="inspector-scroll" key={reset.revision}>
      <section className="box-step" hidden={current.id !== 'size'} aria-label="Size settings"><SizePanel {...panel} /></section>
      <section className="box-step" hidden={current.id !== 'compartments'} aria-label="Compartment settings"><CompartmentsPanel {...panel} error={error} /></section>
      <section className="box-step" hidden={current.id !== 'front'} aria-label="Front settings"><FrontPanel {...panel} /></section>
      <section className="box-step" hidden={current.id !== 'download'} aria-label="Download"><DownloadPanel box={box} mesh={props.mesh} /></section>
    </div>
  </aside>;
}
