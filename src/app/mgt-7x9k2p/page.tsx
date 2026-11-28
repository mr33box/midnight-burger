import React, { Suspense } from 'react';
import { redirect } from 'next/navigation';
import { connection } from 'next/server';
import { AdminDashboard } from '@/components/admin/AdminDashboard';
import { ADMIN_BASE_PATH, getAdminSession } from '@/lib/auth';
import { computeRestaurantStatus } from '@/lib/hours';
import {
  getAdminStats,
  getRestaurantSettings,
  listIngredients,
  listOffers,
  listOrders,
  listProducts,
} from '@/lib/queries';

async function AdminLoader() {
  await connection();
  const session = await getAdminSession();
  if (!session || (session.role !== 'admin' && session.role !== 'owner')) {
    redirect(`${ADMIN_BASE_PATH}/login`);
  }

  const settings = getRestaurantSettings();
  const status = computeRestaurantStatus(settings);
  const orders = listOrders({ limit: 150 });
  const stats = getAdminStats();
  const products = listProducts(true);
  const ingredients = listIngredients(true);
  const offers = listOffers(true);

  return (
    <AdminDashboard
      adminName={session.displayName}
      initialCsrfToken={session.csrfToken}
      initialSettings={settings}
      initialStatus={status}
      initialOrders={orders}
      initialStats={stats}
      initialProducts={products}
      initialIngredients={ingredients}
      initialOffers={offers}
    />
  );
}

export default function ManagementPortalPage() {
  return (
    <Suspense
      fallback={
        <div className="min-h-screen bg-[#111111] flex items-center justify-center">
          <div className="w-10 h-10 rounded-full border-2 border-orange-500 border-t-transparent animate-spin" />
        </div>
      }
    >
      <AdminLoader />
    </Suspense>
  );
}
