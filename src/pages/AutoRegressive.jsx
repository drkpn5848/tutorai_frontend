import {useState} from "react";
import {
    ArrowUpRight,
    Braces,
    Check,
    ChevronDown,
    Cpu,
    Hash,
    LoaderCircle,
    RotateCcw,
    Sparkles,
    WandSparkles
} from "lucide-react";
import {callApi} from "../api";
import {useAuth} from "../context/AuthContext";
import "./AutoRegressive.css";

const STARTER_QUERY = "The capital of india is new";

const EmbeddingPreview = ({title, embedding, tokens}) => {
    const dimensions = embedding?.dimensions;
    const preview = Array.isArray(embedding?.preview) ? embedding.preview : [];
    const values = preview.flatMap((row) => Array.isArray(row) ? row : []);
    const maxValue = Math.max(...values.map((value) => Math.abs(Number(value) || 0)), 0.001);
    return (
        <details className="ar-embedding-card">
            <summary>
                <span className="ar-embedding-icon"><Braces size={16} aria-hidden="true" /></span>
                <span className="ar-embedding-name">{title}</span>
                <span className="ar-dimension-pill">
                    {Array.isArray(dimensions) ? dimensions.join(" × ") : "Preview"}
                </span>
                <ChevronDown className="ar-embedding-chevron" size={16} aria-hidden="true" />
            </summary>
            <div className="ar-embedding-content">
                <div className="ar-heatmap-legend" aria-label="Embedding value scale">
                    <span><i className="is-negative" /> Negative</span>
                    <span><i className="is-neutral" /> Near zero</span>
                    <span><i className="is-positive" /> Positive</span>
                    <span className="ar-preview-note">Showing {preview[0]?.length ?? 0} of {dimensions?.[2] ?? "—"} dimensions</span>
                </div>
                {preview.length > 0 ? (
                    <div className="ar-heatmap" role="table" aria-label={`${title} preview by token`}>
                        {preview.map((row, rowIndex) => {
                            const token = tokens[rowIndex] ?? `Token ${rowIndex + 1}`;
                            return (
                                <div className="ar-heatmap-row" role="row" key={`${token}-${rowIndex}`}>
                                    <span className="ar-heatmap-token" role="rowheader" title={token}>{token}</span>
                                    <div className="ar-heatmap-cells">
                                        {(Array.isArray(row) ? row : []).map((value, columnIndex) => {
                                            const numericValue = Number(value) || 0;
                                            const intensity = Math.round(14 + (Math.abs(numericValue) / maxValue) * 55);
                                            const backgroundColor = numericValue < 0
                                                ? `hsl(256 68% ${96 - intensity / 2}%)`
                                                : `hsl(157 50% ${96 - intensity / 2}%)`;
                                            return (
                                                <span
                                                    className="ar-heatmap-cell"
                                                    role="cell"
                                                    key={columnIndex}
                                                    style={{backgroundColor}}
                                                    title={`Dimension ${columnIndex + 1}: ${numericValue.toFixed(4)}`}
                                                >
                                                    {numericValue.toFixed(2)}
                                                </span>
                                            );
                                        })}
                                    </div>
                                </div>
                            );
                        })}
                    </div>
                ) : (
                    <p className="ar-no-preview">The model did not include a preview for this embedding.</p>
                )}
            </div>
        </details>
    );
};

const AutoRegressive = () => {
    const {csrf} = useAuth();
    const [query, setQuery] = useState(STARTER_QUERY);
    const [topK, setTopK] = useState(10);
    const [result, setResult] = useState(null);
    const [loading, setLoading] = useState(false);
    const [error, setError] = useState("");

    const handleSubmit = (event) => {
        event.preventDefault();
        const cleanedQuery = query.trim();
        if (!cleanedQuery || loading) return;

        setLoading(true);
        setError("");
        setResult(null);

        callApi(
            "POST",
            "/autoregressive/predict",
            {query: cleanedQuery, topk: Number(topK)},
            null,
            (response) => {
                setLoading(false);
                const payload = response?.data?.predictions ? response.data : response;
                if (!response?.status || !Array.isArray(payload?.predictions)) {
                    setError(response?.message || "The model couldn't generate predictions. Please try again.");
                    return;
                }
                setResult(payload);
            },
            csrf,
            (requestError) => {
                setLoading(false);
                setError(requestError.message || "Something went wrong while contacting the model.");
            }
        );
    };

    const predictions = Array.isArray(result?.predictions) ? result.predictions : [];
    const maxProbability = Math.max(...predictions.map((prediction) => Number(prediction.probability) || 0), 1);
    const tokenNames = Array.isArray(result?.tokens) ? result.tokens : [];
    const tokenIds = Array.isArray(result?.tokenIds) ? result.tokenIds : [];
    const embeddingTypes = [
        ["Token embedding", result?.token_embedding],
        ["Position embedding", result?.positional_embedding],
        ["Combined embedding", result?.combined_embedding]
    ].filter(([, embedding]) => embedding);

    return (
        <div className="ar-page">
            <section className="ar-hero">
                <div className="ar-hero-copy">
                    <p className="ar-eyebrow"><Sparkles size={13} aria-hidden="true" /> LANGUAGE MODEL PLAYGROUND</p>
                    <h2>See what comes <span>next.</span></h2>
                    <p className="ar-subtitle">
                        Explore how GPT-2 continues your text, one token at a time.
                        Tune the number of predictions and inspect the model&apos;s embeddings.
                    </p>
                </div>
                <div className="ar-model-badge"><span /> GPT-2 <span className="ar-badge-divider" /> AUTOREGRESSIVE</div>
            </section>

            <form className="ar-prompt-card" onSubmit={handleSubmit}>
                <div className="ar-card-heading">
                    <div className="ar-heading-icon"><WandSparkles size={17} aria-hidden="true" /></div>
                    <div>
                        <h3>Give the model a starting point</h3>
                        <p>Write a prompt and GPT-2 will predict the most likely next tokens.</p>
                    </div>
                </div>

                <label className="ar-prompt-label" htmlFor="ar-prompt">YOUR PROMPT</label>
                <div className="ar-textarea-wrap">
                    <textarea
                        id="ar-prompt"
                        value={query}
                        onChange={(event) => setQuery(event.target.value)}
                        placeholder="Start typing something..."
                        rows={3}
                        maxLength={1000}
                        required
                        disabled={loading}
                    />
                    <span className="ar-character-count">{query.length}/1000</span>
                </div>

                <div className="ar-form-footer">
                    <div className="ar-control-group">
                        <label htmlFor="ar-top-k"><Hash size={14} aria-hidden="true" /> Predictions</label>
                        <div className="ar-number-control">
                            <input
                                id="ar-top-k"
                                type="number"
                                min="1"
                                max="50"
                                value={topK}
                                onChange={(event) => setTopK(Math.min(50, Math.max(1, Number(event.target.value) || 1)))}
                                disabled={loading}
                            />
                            <span>top-k</span>
                        </div>
                        <span className="ar-range-note">1–20 tokens</span>
                    </div>
                    <div className="ar-form-actions">
                        <span className="ar-api-hint"><span className="ar-method">POST</span> /autoregressive/predict</span>
                        <button className="ar-run-button" type="submit" disabled={loading || !query.trim()}>
                            {loading ? <LoaderCircle className="ar-spinner" size={16} aria-hidden="true" /> : <Sparkles size={15} aria-hidden="true" />}
                            {loading ? "Generating..." : "Generate predictions"}
                            {!loading && <ArrowUpRight size={15} aria-hidden="true" />}
                        </button>
                    </div>
                </div>
                {error && (
                    <div className="ar-error" role="alert">
                        <span className="ar-error-mark">!</span>
                        <span>{error}</span>
                        <button type="button" onClick={handleSubmit}>Try again</button>
                    </div>
                )}
            </form>

            {loading && (
                <div className="ar-loading-state" role="status" aria-live="polite">
                    <span className="ar-loading-icon"><LoaderCircle className="ar-spinner" size={19} aria-hidden="true" /></span>
                    <span><strong>Thinking ahead</strong><small>GPT-2 is finding the most likely continuations...</small></span>
                </div>
            )}

            {!result && !loading && !error && (
                <section className="ar-empty-state">
                    <div className="ar-empty-art" aria-hidden="true">
                        <span className="ar-orbit ar-orbit-one" />
                        <span className="ar-orbit ar-orbit-two" />
                        <span className="ar-empty-spark"><Sparkles size={22} /></span>
                        <span className="ar-empty-token">next?</span>
                    </div>
                    <h3>Your next token is waiting</h3>
                    <p>Run a prediction to see the model&apos;s top continuations, token IDs, and embedding patterns.</p>
                    <button className="ar-example-button" type="button" onClick={() => setQuery(STARTER_QUERY)}>
                        <Check size={14} aria-hidden="true" /> Try the India example
                    </button>
                </section>
            )}

            {result && (
                <div className="ar-results">
                    <section className="ar-result-card ar-predictions-card">
                        <div className="ar-results-heading">
                            <div>
                                <p className="ar-section-eyebrow"><Cpu size={13} aria-hidden="true" /> MODEL OUTPUT</p>
                                <h3>Next-token predictions</h3>
                                <p className="ar-result-description">
                                    The most likely continuations after <strong>“{result.query || query.trim()}”</strong>
                                </p>
                            </div>
                            <span className="ar-result-model">{result.model || "GPT-2"} <span className="ar-success-dot" /> ready</span>
                        </div>

                        <div className="ar-token-strip">
                            <div className="ar-subsection-heading">
                                <span>INPUT TOKENS</span>
                                <span>{tokenNames.length} tokens</span>
                            </div>
                            <div className="ar-token-list">
                                {tokenNames.map((token, index) => (
                                    <span className="ar-token-chip" key={`${token}-${index}`}>
                                        <code>{token}</code>
                                        {tokenIds[index] !== undefined && <small>{tokenIds[index]}</small>}
                                    </span>
                                ))}
                                {tokenNames.length === 0 && <span className="ar-muted-note">No token breakdown returned.</span>}
                            </div>
                        </div>

                        <div className="ar-prediction-list">
                            <div className="ar-subsection-heading">
                                <span>RANKED CONTINUATIONS</span>
                                <span>Top {result.topk ?? predictions.length}</span>
                            </div>
                            {predictions.map((prediction, index) => {
                                const probability = Number(prediction.probability) || 0;
                                return (
                                    <div className="ar-prediction-row" key={`${prediction.tokenId}-${index}`}>
                                        <span className="ar-rank">{String(index + 1).padStart(2, "0")}</span>
                                        <div className="ar-prediction-token">
                                            <code>{prediction.token}</code>
                                            <small>ID {prediction.tokenId}</small>
                                        </div>
                                        <div
                                            className="ar-probability-track"
                                            role="progressbar"
                                            aria-label={`${prediction.token} relative probability`}
                                            aria-valuemin="0"
                                            aria-valuemax="100"
                                            aria-valuenow={Math.round((probability / maxProbability) * 100)}
                                        >
                                            <span style={{width: `${Math.min(100, (probability / maxProbability) * 100)}%`}} />
                                        </div>
                                        <strong className="ar-probability-value">{probability.toFixed(2)}<small>%</small></strong>
                                    </div>
                                );
                            })}
                            {predictions.length === 0 && <p className="ar-muted-note">No predictions were returned for this prompt.</p>}
                        </div>
                        <button className="ar-run-again" type="button" onClick={() => {
                            setQuery(result.query || query);
                            setResult(null);
                            setError("");
                        }}>
                            <RotateCcw size={14} aria-hidden="true" /> Adjust prompt &amp; run again
                        </button>
                    </section>

                    <section className="ar-result-card ar-embeddings-section">
                        <div className="ar-embeddings-heading">
                            <div className="ar-heading-icon ar-heading-icon-blue"><Braces size={17} aria-hidden="true" /></div>
                            <div>
                                <h3>Inside the embedding space</h3>
                                <p>Each token becomes a vector the model can understand.</p>
                            </div>
                            <span className="ar-vector-dimensions">768 <small>dimensions</small></span>
                        </div>
                        {embeddingTypes.length > 0 ? (
                            <div className="ar-embedding-list">
                                {embeddingTypes.map(([title, embedding]) => (
                                    <EmbeddingPreview
                                        key={title}
                                        title={title}
                                        embedding={embedding}
                                        tokens={tokenNames}
                                    />
                                ))}
                            </div>
                        ) : (
                            <p className="ar-muted-note">Embedding previews were not included in this response.</p>
                        )}
                        <p className="ar-embedding-footnote">
                            Color shows direction and strength for the previewed dimensions. Expand a row to inspect values.
                        </p>
                    </section>
                </div>
            )}
        </div>
    );
};

export default AutoRegressive;
