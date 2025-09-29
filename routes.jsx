import { createHashRouter } from 'react-router-dom';
import AIImageProcessor from './src/pages/AIImageProcessor';

const router = createHashRouter([
  {
    path: '/',
    element: <AIImageProcessor />
  }
]);

export default router;