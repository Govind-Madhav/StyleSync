import { useMemo, useState } from "react";

const API_BASE = "http://localhost:4000";

export default function App() {
  const [personImage, setPersonImage] = useState(null);
  const [clothImage, setClothImage] = useState(null);
  const [jobId, setJobId] = useState("");
  const [status, setStatus] = useState("idle");
  const [resultUrl, setResultUrl] = useState("");
  const [error, setError] = useState("");

  const canSubmit = useMemo(() => personImage && clothImage, [personImage, clothImage]);

  const onGenerate = async () => {
    if (!canSubmit) return;

    setError("");
    setStatus("uploading");
    setResultUrl("");

    try {
      const form = new FormData();
      form.append("personImage", personImage);
      form.append("clothImage", clothImage);

      const createRes = await fetch(`${API_BASE}/api/tryon/jobs`, {
        method: "POST",
        body: form,
      });

      if (!createRes.ok) {
        throw new Error("Failed to create try-on job");
      }

      const createData = await createRes.json();
      setJobId(createData.jobId);
      setStatus("processing");

      let attempts = 0;
      const maxAttempts = 30;

      const poll = async () => {
        const jobRes = await fetch(`${API_BASE}/api/tryon/jobs/${createData.jobId}`);
        if (!jobRes.ok) throw new Error("Failed to fetch job status");
        const jobData = await jobRes.json();

        setStatus(jobData.status);

        if (jobData.status === "completed") {
          setResultUrl(`${API_BASE}${jobData.resultUrl || ""}`);
          return;
        }

        attempts += 1;
        if (attempts >= maxAttempts) {
          throw new Error("Timed out waiting for result");
        }

        await new Promise((resolve) => setTimeout(resolve, 1500));
        await poll();
      };

      await poll();
    } catch (err) {
      setStatus("error");
      setError(err instanceof Error ? err.message : "Unexpected error");
    }
  };

  return (
    <main className="page">
      <section className="card">
        <h1>StyleSync Static Try-On</h1>
        <p className="muted">Upload a user photo and cloth image, then generate.</p>

        <label>
          <span>User Image</span>
          <input
            type="file"
            accept="image/*"
            onChange={(e) => setPersonImage(e.target.files?.[0] || null)}
          />
        </label>

        <label>
          <span>Cloth Image</span>
          <input
            type="file"
            accept="image/*"
            onChange={(e) => setClothImage(e.target.files?.[0] || null)}
          />
        </label>

        <button disabled={!canSubmit || status === "uploading" || status === "processing"} onClick={onGenerate}>
          {status === "uploading" || status === "processing" ? "Generating..." : "Generate Try-On"}
        </button>

        {jobId && <p className="muted">Job: {jobId}</p>}
        {status !== "idle" && <p>Status: {status}</p>}
        {error && <p className="error">{error}</p>}

        {resultUrl && (
          <div className="result">
            <h2>Result</h2>
            <img src={resultUrl} alt="Try-on result" />
          </div>
        )}
      </section>
    </main>
  );
}
