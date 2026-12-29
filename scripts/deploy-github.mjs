import { readFile, readdir, stat } from "node:fs/promises";
import { join, relative, resolve } from "node:path";

const token = process.env.GITHUB_TOKEN;
const repoName = process.env.GITHUB_REPO || "embedded-study-plan";
const branch = process.env.GITHUB_BRANCH || "main";
const root = resolve(process.cwd());

if (!token) {
  console.error("请先设置 GITHUB_TOKEN。");
  process.exit(1);
}

const ignoredDirs = new Set([".git", ".tools", "node_modules", ".DS_Store"]);
const ignoredFiles = new Set([".DS_Store"]);
const apiBase = "https://api.github.com";

async function api(path, options = {}) {
  const response = await fetch(`${apiBase}${path}`, {
    ...options,
    headers: {
      Authorization: `Bearer ${token}`,
      Accept: "application/vnd.github+json",
      "X-GitHub-Api-Version": "2022-11-28",
      "User-Agent": "embed26-deployer",
      "Content-Type": "application/json",
      ...options.headers,
    },
  });
  const text = await response.text();
  const data = text ? JSON.parse(text) : null;
  if (!response.ok) {
    const error = new Error(data?.message || `GitHub API ${response.status}`);
    error.status = response.status;
    error.details = data;
    throw error;
  }
  return data;
}

async function collectFiles(directory, files = []) {
  for (const entry of await readdir(directory)) {
    if (ignoredDirs.has(entry)) continue;
    const fullPath = join(directory, entry);
    const info = await stat(fullPath);
    if (info.isDirectory()) await collectFiles(fullPath, files);
    else if (!ignoredFiles.has(entry)) files.push(fullPath);
  }
  return files;
}

async function main() {
  const user = await api("/user");
  const owner = user.login;
  let repo;
  try {
    repo = await api(`/repos/${owner}/${repoName}`);
  } catch (error) {
    if (error.status !== 404) throw error;
    repo = await api("/user/repos", {
      method: "POST",
      body: JSON.stringify({
        name: repoName,
        description: "EMBED/26: a 26-week embedded systems career calendar with daily plans, weekly tests, reflections and encrypted sync.",
        private: false,
        has_issues: true,
        has_wiki: false,
        auto_init: false,
      }),
    });
  }

  let parentSha = null;
  let baseTree = null;
  try {
    const ref = await api(`/repos/${owner}/${repoName}/git/ref/heads/${branch}`);
    parentSha = ref.object.sha;
    const parentCommit = await api(`/repos/${owner}/${repoName}/git/commits/${parentSha}`);
    baseTree = parentCommit.tree.sha;
  } catch (error) {
    if (error.status !== 404 && error.status !== 409) throw error;
    // GitHub's Git Data API rejects blob creation until an empty repository
    // has at least one commit, so seed the branch through the Contents API.
    await api(`/repos/${owner}/${repoName}/contents/.nojekyll`, {
      method: "PUT",
      body: JSON.stringify({
        message: "chore: initialize site repository",
        content: Buffer.from("\n").toString("base64"),
        branch,
      }),
    });
    const ref = await api(`/repos/${owner}/${repoName}/git/ref/heads/${branch}`);
    parentSha = ref.object.sha;
    const parentCommit = await api(`/repos/${owner}/${repoName}/git/commits/${parentSha}`);
    baseTree = parentCommit.tree.sha;
  }

  const files = await collectFiles(root);
  const treeEntries = [];
  for (const file of files) {
    const relativePath = relative(root, file).replaceAll("\\", "/");
    const content = await readFile(file);
    const blob = await api(`/repos/${owner}/${repoName}/git/blobs`, {
      method: "POST",
      body: JSON.stringify({ content: content.toString("base64"), encoding: "base64" }),
    });
    treeEntries.push({
      path: relativePath,
      mode: "100644",
      type: "blob",
      sha: blob.sha,
    });
  }

  const treePayload = { tree: treeEntries };
  if (baseTree) treePayload.base_tree = baseTree;
  const tree = await api(`/repos/${owner}/${repoName}/git/trees`, {
    method: "POST",
    body: JSON.stringify(treePayload),
  });

  const identity = {
    name: user.name || user.login,
    email: user.email || `${user.login}@users.noreply.github.com`,
  };
  const commit = await api(`/repos/${owner}/${repoName}/git/commits`, {
    method: "POST",
    body: JSON.stringify({
      message: parentSha
        ? "feat: refine study calendar and launch latest build"
        : "feat: launch EMBED/26 embedded career calendar",
      tree: tree.sha,
      parents: parentSha ? [parentSha] : [],
      author: identity,
      committer: identity,
    }),
  });

  if (parentSha) {
    await api(`/repos/${owner}/${repoName}/git/refs/heads/${branch}`, {
      method: "PATCH",
      body: JSON.stringify({ sha: commit.sha, force: false }),
    });
  } else {
    await api(`/repos/${owner}/${repoName}/git/refs`, {
      method: "POST",
      body: JSON.stringify({ ref: `refs/heads/${branch}`, sha: commit.sha }),
    });
  }

  let pages;
  try {
    pages = await api(`/repos/${owner}/${repoName}/pages`, {
      method: "POST",
      body: JSON.stringify({
        build_type: "legacy",
        source: { branch, path: "/" },
      }),
    });
  } catch (error) {
    if (error.status !== 409 && error.status !== 422) throw error;
    pages = await api(`/repos/${owner}/${repoName}/pages`, {
      method: "PUT",
      body: JSON.stringify({
        build_type: "legacy",
        source: { branch, path: "/" },
      }),
    });
  }

  console.log(
    JSON.stringify(
      {
        repository: `https://github.com/${owner}/${repoName}`,
        pages: pages?.html_url || `https://${owner.toLowerCase()}.github.io/${repoName}/`,
        pagesStatus: pages?.status || "building",
        commit: commit.sha,
        files: files.length,
      },
      null,
      2
    )
  );
}

main().catch((error) => {
  console.error(error.message);
  if (error.details) console.error(JSON.stringify(error.details));
  process.exit(1);
});
