import { NextRequest, NextResponse } from "next/server";
import { getWeatherForecast } from "@/lib/weather";

export async function GET(req: NextRequest) {
  const sp = req.nextUrl.searchParams;
  const destination = sp.get("destination") || "Bali";
  const lat = Number(sp.get("lat") || -8.7278);
  const lng = Number(sp.get("lng") || 115.5444);
  const today = new Date();
  const defaultDate = `${today.getFullYear()}-${String(today.getMonth() + 1).padStart(
    2,
    "0"
  )}-${String(today.getDate()).padStart(2, "0")}`;
  const target_date = sp.get("date") || defaultDate;
  const duration_days = Number(sp.get("days") || 5);

  const forecast = await getWeatherForecast({
    destination,
    latitude: lat,
    longitude: lng,
    target_date,
    duration_days,
  });

  return NextResponse.json(forecast);
}
