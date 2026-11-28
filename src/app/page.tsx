import React, { Suspense } from 'react';
import { connection } from 'next/server';
import { CustomerOrderFlow } from '@/components/customer/CustomerOrderFlow';
import { getCustomerSession } from '@/lib/auth';
import { computeRestaurantStatus } from '@/lib/hours';
import { isOfferCurrentlyValid } from '@/lib/pricing';
import {
  getRestaurantSettings,
  listCustomerOrders,
  listOffers,
  listProducts,
} from '@/lib/queries';

async function CustomerStoreLoader() {
  await connection();
  const settings = getRestaurantSettings();
  const status = computeRestaurantStatus(settings);
  const products = listProducts(false);
  const offers = listOffers(false).filter((o) => isOfferCurrentlyValid(o));
  const customerSession = await getCustomerSession();
  const myOrders = customerSession
    ? listCustomerOrders(customerSession.sessionId).map((o) => ({
        ...o,
        customerSessionId: null,
      }))
    : [];

  return (
    <CustomerOrderFlow
      initialSettings={settings}
      initialStatus={status}
      initialProducts={products}
      initialOffers={offers}
      initialMyOrders={myOrders}
    />
  );
}

export default function HomePage() {
  return (
    <Suspense
      fallback={
        <div className="min-h-screen bg-[#111111] flex items-center justify-center">
          <div className="w-10 h-10 rounded-full border-2 border-orange-500 border-t-transparent animate-spin" />
        </div>
      }
    >
      <CustomerStoreLoader />
    </Suspense>
  );
}
