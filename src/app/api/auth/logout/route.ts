import { NextResponse } from 'next/server';

export async function POST() {
  // token 存储在 localStorage，前端自行清除即可
  return NextResponse.json({ success: true });
}
