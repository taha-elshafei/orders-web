import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import { BrowserRouter } from 'react-router';
import { AppRoutes } from './app/routes.js';
import { CartProvider } from './features/cart/cart-context.js';
import { SessionProvider } from './features/auth/session/session-context.js';
import './styles/global.css';

const container = document.getElementById('root');
if (!container) throw new Error('#root container missing from index.html');

createRoot(container).render(
  <StrictMode>
    <BrowserRouter>
      <SessionProvider>
        <CartProvider>
          <AppRoutes />
        </CartProvider>
      </SessionProvider>
    </BrowserRouter>
  </StrictMode>,
);
