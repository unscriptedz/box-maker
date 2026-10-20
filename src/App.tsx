import { DesignStudio } from './studio/DesignStudio';
import { storageBoxStudioModule } from './generators/storage-box/studio';
import './App.css';

export default function App() {
  return <DesignStudio module={storageBoxStudioModule} />;
}
