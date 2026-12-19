// Account deletion now sends its own confirmation from the authenticated endpoint.
export function POST() {
  return new Response(null, { status: 410 });
}
