/**
 * boundary ফাইলে (public/geo/bd-thana.geojson, ২০২০ সালের) যেসব থানার সীমানা নেই,
 * সেগুলোর ক্লাস্টার বসানোর আনুমানিক অবস্থান। key = "District|Thana"
 */
export const APPROX_THANA_POINTS: Record<string, { lat: number; lng: number }> = {
  "Barguna|Taltali": { lat: 21.99, lng: 90.07 },
  "Patuakhali|Rangabali": { lat: 21.93, lng: 90.45 },
  "Chattogram|Karnaphuli": { lat: 22.29, lng: 91.85 },
  "Cumilla|Lalmai": { lat: 23.36, lng: 91.13 },
  "Cox's Bazar|Eidgaon": { lat: 21.55, lng: 92.06 },
  "Khagrachhari|Guimara": { lat: 22.93, lng: 91.9 },
  "Dhaka|Banani": { lat: 23.794, lng: 90.4043 },
  "Dhaka|Wari": { lat: 23.718, lng: 90.417 },
  "Gazipur|Tongi": { lat: 23.8915, lng: 90.4023 },
  "Madaripur|Dasar": { lat: 23.09, lng: 90.13 },
  "Mymensingh|Tarakanda": { lat: 24.86, lng: 90.38 },
  "Natore|Naldanga": { lat: 24.45, lng: 88.98 },
  "Rajshahi|Rajshahi Sadar": { lat: 24.3745, lng: 88.6042 },
  "Habiganj|Shaistaganj": { lat: 24.28, lng: 91.46 },
  "Sunamganj|Madhyanagar": { lat: 25.05, lng: 91.0 },
  "Sylhet|Osmani Nagar": { lat: 24.73, lng: 91.78 },
};
