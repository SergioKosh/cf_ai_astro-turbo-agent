import manifest from "__STATIC_CONTENT_MANIFEST";
import { getAssetFromKV } from "@cloudflare/kv-asset-handler";

export default {
    async fetch(request, env, ctx) {
        const url = new URL(request.url);

        try {
            // API endpoint
            if (url.pathname === "/api/chat" && request.method === "POST") {
                const mod = await import("./api/chat.js");
                return mod.onRequestPost({ request, env });
            }

            // Redirect root to chat page
            if (url.pathname === "/") {
                return Response.redirect(`${url.origin}/astro-chat.html`, 302);
            }

            // Serve static assets from KV using the correct approach
            return await getAssetFromKV(
                {
                    request,
                    waitUntil: ctx.waitUntil.bind(ctx)
                },
                {
                    ASSET_NAMESPACE: env.__STATIC_CONTENT,
                    ASSET_MANIFEST: JSON.parse(manifest),
                }
            );
        } catch (err) {
            return new Response(
                `Worker error: ${err.message || err.toString()}`,
                { status: 500, headers: { "Content-Type": "text/plain" } }
            );
        }
    },
};