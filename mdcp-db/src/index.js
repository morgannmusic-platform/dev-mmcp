export default {
    async fetch(request, env) {
        const url = new URL(request.url);
        const corsHeaders = {
            "Access-Control-Allow-Origin": "*",
            "Access-Control-Allow-Methods": "GET, POST, OPTIONS",
            "Access-Control-Allow-Headers": "Content-Type, Authorization",
        };

        if (request.method === "OPTIONS") {
            return new Response(null, { headers: corsHeaders });
        }

        // --- LECTURE / TÉLÉCHARGEMENT DIRECT DES FICHIERS R2 ---
        if (request.method === "GET" && url.pathname === "/file") {
            const key = url.searchParams.get("key");
            const forceDownload = url.searchParams.get("download") === "1";

            if (!key) {
                return new Response("Paramètre key manquant", { status: 400, headers: corsHeaders });
            }

            const object = await env.PROJECTS_R2.get(key);
            if (!object) {
                return new Response("Fichier introuvable sur R2", { status: 404, headers: corsHeaders });
            }

            const headers = new Headers(corsHeaders);
            object.writeHttpMetadata(headers);
            headers.set("etag", object.httpEtag);

            const originalName = key.split("/").pop().replace(/^\d+_/, "");
            if (forceDownload) {
                headers.set("Content-Disposition", `attachment; filename="${encodeURIComponent(originalName)}"`);
            } else {
                headers.set("Content-Disposition", `inline; filename="${encodeURIComponent(originalName)}"`);
            }

            return new Response(object.body, { headers });
        }

        if (request.method !== "POST") {
            return new Response(JSON.stringify({ error: "Méthode non autorisée" }), {
                status: 405,
                headers: { ...corsHeaders, "Content-Type": "application/json" }
            });
        }

        const contentType = request.headers.get("content-type") || "";

        // --- UPLOAD MULTIPART VERS R2 ---
        if (contentType.includes("multipart/form-data")) {
            try {
                const formData = await request.formData();
                const file = formData.get("file");
                const projectId = formData.get("project_id");
                const category = formData.get("category");

                if (!file || !projectId || !category) {
                    return new Response(JSON.stringify({ error: "Fichier, project_id et category requis" }), {
                        status: 400,
                        headers: { ...corsHeaders, "Content-Type": "application/json" }
                    });
                }

                const safeName = file.name.replace(/[^a-zA-Z0-9._-]/g, "_");
                const r2Key = `projects/${projectId}/${category}/${Date.now()}_${safeName}`;

                await env.PROJECTS_R2.put(r2Key, await file.arrayBuffer(), {
                    httpMetadata: {
                        contentType: file.type || "application/octet-stream"
                    }
                });

                const { meta } = await env.DB.prepare(`
                    INSERT INTO project_files (project_id, category, file_name, r2_key, mime_type, file_size)
                    VALUES (?, ?, ?, ?, ?, ?)
                `).bind(projectId, category, file.name, r2Key, file.type || "application/octet-stream", file.size || 0).run();

                return new Response(JSON.stringify({
                    success: true,
                    file: {
                        id: meta.last_row_id,
                        project_id: projectId,
                        category,
                        file_name: file.name,
                        r2_key: r2Key,
                        mime_type: file.type || "application/octet-stream",
                        file_size: file.size || 0
                    }
                }), {
                    headers: { ...corsHeaders, "Content-Type": "application/json" }
                });
            } catch (err) {
                return new Response(JSON.stringify({ error: err.message }), {
                    status: 500,
                    headers: { ...corsHeaders, "Content-Type": "application/json" }
                });
            }
        }

        // --- REQUÊTES JSON ---
        try {
            const data = await request.json();
            const { action } = data;

            // --- AUTH & USERS ---
            if (action === "GET_USER") {
                const { results } = await env.DB.prepare("SELECT * FROM users WHERE uid = ?").bind(data.uid).all();
                return new Response(JSON.stringify({ success: true, user: results[0] || null }), {
                    headers: { ...corsHeaders, "Content-Type": "application/json" }
                });
            }

            if (action === "SAVE_USER") {
                await env.DB.prepare(`
                    INSERT INTO users (uid, email, displayName, phone, company, admin, updated_at)
                    VALUES (?, ?, ?, ?, ?, 0, CURRENT_TIMESTAMP)
                    ON CONFLICT(uid) DO UPDATE SET
                        email = excluded.email,
                        displayName = excluded.displayName,
                        phone = excluded.phone,
                        company = excluded.company,
                        updated_at = CURRENT_TIMESTAMP
                `).bind(data.uid, data.email || "", data.displayName || "", data.phone || "", data.company || "").run();

                return new Response(JSON.stringify({ success: true, message: "Profil mis à jour" }), {
                    headers: { ...corsHeaders, "Content-Type": "application/json" }
                });
            }

            if (action === "GET_ALL_USERS") {
                const { results } = await env.DB.prepare("SELECT * FROM users ORDER BY rowid DESC").all();
                return new Response(JSON.stringify({ success: true, users: results }), {
                    headers: { ...corsHeaders, "Content-Type": "application/json" }
                });
            }

            // --- ENVOI DE MAIL (BREVO API) ---
            if (action === "SEND_BREVO_EMAIL") {
                const { to, subject, htmlContent } = data;
                if (!to || !subject || !htmlContent) {
                    return new Response(JSON.stringify({ error: "Destinataire, sujet et contenu requis" }), { status: 400, headers: corsHeaders });
                }

                const response = await fetch("https://api.brevo.com/v3/smtp/email", {
                    method: "POST",
                    headers: {
                        "accept": "application/json",
                        "api-key": env.BREVO_API_KEY,
                        "content-type": "application/json"
                    },
                    body: JSON.stringify({
                        sender: { name: "Morgann Dev CP", email: "contact@mm-cp.uk" },
                        to: Array.isArray(to) ? to.map(e => ({ email: e })) : [{ email: to }],
                        subject: subject,
                        htmlContent: htmlContent
                    })
                });

                const brevoRes = await response.json();
                if (!response.ok) throw new Error(brevoRes.message || "Erreur Brevo API");

                return new Response(JSON.stringify({ success: true, brevoRes }), {
                    headers: { ...corsHeaders, "Content-Type": "application/json" }
                });
            }

            // --- PROJETS ---
            if (action === "GET_PROJECTS") {
                const { results } = await env.DB.prepare(`
                    SELECT p.*, u.displayName AS user_name, u.email AS user_email, u.company AS user_company
                    FROM projects p
                    LEFT JOIN users u ON p.user_uid = u.uid
                    ORDER BY p.id DESC
                `).all();
                return new Response(JSON.stringify({ success: true, projects: results }), {
                    headers: { ...corsHeaders, "Content-Type": "application/json" }
                });
            }

            if (action === "GET_USER_PROJECTS") {
                const { results } = await env.DB.prepare(`
                    SELECT * FROM projects WHERE user_uid = ? ORDER BY id DESC
                `).bind(data.user_uid).all();
                return new Response(JSON.stringify({ success: true, projects: results }), {
                    headers: { ...corsHeaders, "Content-Type": "application/json" }
                });
            }

            if (action === "GET_PROJECT_FULL") {
                const id = data.id;
                const [projRes, usersRes, versionsRes, devlogsRes, accountsRes, filesRes] = await Promise.all([
                    env.DB.prepare(`
                        SELECT p.*, u.displayName AS user_name, u.email AS user_email, u.company AS user_company, u.phone AS user_phone
                        FROM projects p
                        LEFT JOIN users u ON p.user_uid = u.uid
                        WHERE p.id = ?
                    `).bind(id).all(),
                    env.DB.prepare("SELECT uid, displayName, email, company FROM users ORDER BY rowid DESC").all(),
                    env.DB.prepare("SELECT * FROM project_versions WHERE project_id = ? ORDER BY id DESC").bind(id).all(),
                    env.DB.prepare("SELECT * FROM project_devlogs WHERE project_id = ? ORDER BY id DESC").bind(id).all(),
                    env.DB.prepare("SELECT * FROM project_accounts WHERE project_id = ? ORDER BY id DESC").bind(id).all(),
                    env.DB.prepare("SELECT * FROM project_files WHERE project_id = ? ORDER BY id DESC").bind(id).all()
                ]);

                return new Response(JSON.stringify({
                    success: true,
                    project: projRes.results[0] || null,
                    users: usersRes.results || [],
                    versions: versionsRes.results || [],
                    devlogs: devlogsRes.results || [],
                    accounts: accountsRes.results || [],
                    files: filesRes.results || []
                }), {
                    headers: { ...corsHeaders, "Content-Type": "application/json" }
                });
            }

            if (action === "CREATE_PROJECT") {
                const {
                    user_uid, title, description, budget, status, progress,
                    project_type, pages_count, work_time, options, monthly_maintenance, discount
                } = data;

                const optionsJson = Array.isArray(options) ? JSON.stringify(options) : (options || "[]");

                const { meta } = await env.DB.prepare(`
                    INSERT INTO projects (
                        user_uid, title, description, budget, status, progress,
                        project_type, pages_count, work_time, options, monthly_maintenance, discount,
                        created_at, updated_at
                    )
                    VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, CURRENT_TIMESTAMP, CURRENT_TIMESTAMP)
                `).bind(
                    user_uid, title, description || "", Number(budget) || 0, status || "en_cours",
                    Number(progress) || 0, project_type || "landing", Number(pages_count) || 1,
                    work_time || "", optionsJson, Number(monthly_maintenance) || 0, discount || ""
                ).run();

                return new Response(JSON.stringify({ success: true, id: meta.last_row_id }), {
                    headers: { ...corsHeaders, "Content-Type": "application/json" }
                });
            }

            if (action === "UPDATE_PROJECT_PROGRESS") {
                await env.DB.prepare(`
                    UPDATE projects SET progress = ?, status = ? WHERE id = ?
                `).bind(Number(data.progress) || 0, data.status || "en_cours", data.id).run();

                return new Response(JSON.stringify({ success: true }), {
                    headers: { ...corsHeaders, "Content-Type": "application/json" }
                });
            }

            if (action === "UPDATE_PROJECT_FULL") {
                const {
                    id, title, user_uid, progress, status, github_url,
                    project_type, pages_count, discount, work_time,
                    budget, monthly_maintenance, description, options
                } = data;

                const optionsJson = Array.isArray(options) ? JSON.stringify(options) : (options || "[]");

                await env.DB.prepare(`
                    UPDATE projects
                    SET title = ?, user_uid = ?, progress = ?, status = ?, github_url = ?,
                        project_type = ?, pages_count = ?, discount = ?, work_time = ?,
                        budget = ?, monthly_maintenance = ?, description = ?, options = ?,
                        updated_at = CURRENT_TIMESTAMP
                    WHERE id = ?
                `).bind(
                    title || "",
                    user_uid || "",
                    Number(progress) || 0,
                    status || "en_cours",
                    github_url || "",
                    project_type || "landing",
                    Number(pages_count) || 1,
                    discount || "",
                    work_time || "",
                    Number(budget) || 0,
                    Number(monthly_maintenance) || 0,
                    description || "",
                    optionsJson,
                    id
                ).run();

                return new Response(JSON.stringify({ success: true }), {
                    headers: { ...corsHeaders, "Content-Type": "application/json" }
                });
            }

            // --- VERSIONS ---
            if (action === "ADD_PROJECT_VERSION") {
                const { project_id, version, url: versionUrl, notes } = data;
                const { meta } = await env.DB.prepare(`
                    INSERT INTO project_versions (project_id, version, url, notes)
                    VALUES (?, ?, ?, ?)
                `).bind(project_id, version, versionUrl || "", notes || "").run();

                return new Response(JSON.stringify({ success: true, id: meta.last_row_id }), {
                    headers: { ...corsHeaders, "Content-Type": "application/json" }
                });
            }

            if (action === "DELETE_PROJECT_VERSION") {
                await env.DB.prepare("DELETE FROM project_versions WHERE id = ?").bind(data.id).run();
                return new Response(JSON.stringify({ success: true }), {
                    headers: { ...corsHeaders, "Content-Type": "application/json" }
                });
            }

            // --- DEVLOG ---
            if (action === "ADD_PROJECT_DEVLOG") {
                const { project_id, title, content } = data;
                const { meta } = await env.DB.prepare(`
                    INSERT INTO project_devlogs (project_id, title, content)
                    VALUES (?, ?, ?)
                `).bind(project_id, title, content).run();

                return new Response(JSON.stringify({ success: true, id: meta.last_row_id }), {
                    headers: { ...corsHeaders, "Content-Type": "application/json" }
                });
            }

            if (action === "DELETE_PROJECT_DEVLOG") {
                await env.DB.prepare("DELETE FROM project_devlogs WHERE id = ?").bind(data.id).run();
                return new Response(JSON.stringify({ success: true }), {
                    headers: { ...corsHeaders, "Content-Type": "application/json" }
                });
            }

            // --- COMPTES & IDENTIFIANTS SERVICES ---
            if (action === "ADD_PROJECT_ACCOUNT") {
                const { project_id, service_name, email, password, description } = data;
                const { meta } = await env.DB.prepare(`
                    INSERT INTO project_accounts (project_id, service_name, email, password, description)
                    VALUES (?, ?, ?, ?, ?)
                `).bind(project_id, service_name, email || "", password || "", description || "").run();

                return new Response(JSON.stringify({ success: true, id: meta.last_row_id }), {
                    headers: { ...corsHeaders, "Content-Type": "application/json" }
                });
            }

            if (action === "DELETE_PROJECT_ACCOUNT") {
                await env.DB.prepare("DELETE FROM project_accounts WHERE id = ?").bind(data.id).run();
                return new Response(JSON.stringify({ success: true }), {
                    headers: { ...corsHeaders, "Content-Type": "application/json" }
                });
            }

            // --- SUPPRESSION FICHIER R2 + D1 ---
            if (action === "DELETE_PROJECT_FILE") {
                const { id, r2_key } = data;
                if (r2_key) {
                    await env.PROJECTS_R2.delete(r2_key);
                }
                await env.DB.prepare("DELETE FROM project_files WHERE id = ?").bind(id).run();
                return new Response(JSON.stringify({ success: true }), {
                    headers: { ...corsHeaders, "Content-Type": "application/json" }
                });
            }

            return new Response(JSON.stringify({ error: `Action inconnue : ${action}` }), {
                status: 400,
                headers: { ...corsHeaders, "Content-Type": "application/json" }
            });

        } catch (err) {
            return new Response(JSON.stringify({ error: err.message }), {
                status: 500,
                headers: { ...corsHeaders, "Content-Type": "application/json" }
            });
        }
    }
};