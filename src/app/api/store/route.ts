import { NextResponse } from 'next/server';
import { connection } from 'next/server';
import { computeRestaurantStatus } from '@/lib/hours';
import { isOfferCurrentlyValid } from '@/lib/pricing';
import {
  getRestaurantSettings,
  listIngredients,
  listOffers,
  listProducts,
} from '@/lib/queries';

export async function GET() {
  await connection();
  const settings = getRestaurantSettings();
  const status = computeRestaurantStatus(settings);
  const products = listProducts(false);
  const ingredients = listIngredients(false);
  const offers = listOffers(false).filter((o) => isOfferCurrentlyValid(o));

  return NextResponse.json(
    { settings, status, products, ingredients, offers },
    { headers: { 'Cache-Control': 'no-store' } }
  );
}
