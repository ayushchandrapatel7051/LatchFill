import { createRoot } from 'react-dom/client';
import '../style.css';

createRoot(document.getElementById('root')!).render(
  <main>
    <strong>LatchFill</strong>
    <h1>No form connected</h1>
    <p>This development build cannot scan or fill forms. Your page is unchanged.</p>
    <button type="button" onClick={() => window.close()}>Close review</button>
  </main>,
);
