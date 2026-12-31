import { BrowserRouter, Navigate, Route, Routes } from 'react-router-dom';
import { ShopProvider } from './contexts/ShopContext';
import Catalog from './pages/Catalog';
import Bucket from './pages/Bucket';
import Orders from './pages/Orders';
import OrderStatus from './pages/OrderStatus';
import Admin from './pages/Admin';
import SuperAdmin from './pages/SuperAdmin';

export default function App() {
  return (
    <BrowserRouter>
      <ShopProvider>
        <Routes>
          <Route path="/" element={<Admin />} />
          <Route path="/superadmin" element={<SuperAdmin />} />
          <Route path="/s/:slug" element={<Catalog />} />
          <Route path="/s/:slug/bucket" element={<Bucket />} />
          <Route path="/s/:slug/orders" element={<Orders />} />
          <Route path="/s/:slug/order/:id" element={<OrderStatus />} />
          <Route path="/:slug" element={<Catalog />} />
          <Route path="/:slug/bucket" element={<Bucket />} />
          <Route path="/:slug/orders" element={<Orders />} />
          <Route path="/:slug/order/:id" element={<OrderStatus />} />
          <Route path="/bucket" element={<Bucket />} />
          <Route path="/orders" element={<Orders />} />
          <Route path="/order/:id" element={<OrderStatus />} />
          <Route path="/admin" element={<Admin />} />
          <Route path="*" element={<Navigate to="/" replace />} />
        </Routes>
      </ShopProvider>
    </BrowserRouter>
  );
}
