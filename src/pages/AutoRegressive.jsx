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

const AttentionScorePreview = ({attention, tokens}) => {
    const dimensions = Array.isArray(attention?.attentionScoreShape)
        ? attention.attentionScoreShape
        : null;
    const preview = Array.isArray(attention?.attentionScoresPreview)
        ? attention.attentionScoresPreview
        : [];
    const values = preview.flatMap((row) => Array.isArray(row) ? row : []);
    const maxAbsValue = Math.max(...values.map((value) => Math.abs(Number(value) || 0)), 0.001);
    const columnCount = preview[0]?.length || tokens.length || 6;
    const matrixGridStyle = {
        gridTemplateColumns: `58px repeat(${columnCount}, minmax(38px, 1fr))`
    };

    return (
        <details className="ar-embedding-card ar-attention-card" open>
            <summary>
                <span className="ar-embedding-icon"><Hash size={16} aria-hidden="true" /></span>
                <span className="ar-embedding-name">Attention scores</span>
                <span className="ar-dimension-pill">
                    {dimensions ? dimensions.join(" × ") : "Preview"}
                </span>
                <ChevronDown className="ar-embedding-chevron" size={16} aria-hidden="true" />
            </summary>
            <div className="ar-embedding-content">
                {preview.length > 0 ? (
                    <>
                        <div className="ar-heatmap-legend" aria-label="Attention score scale">
                            <span><i className="is-negative" /> Negative</span>
                            <span><i className="is-neutral" /> Near zero</span>
                            <span><i className="is-positive" /> Positive</span>
                            <span className="ar-preview-note">
                                Showing {preview.length} × {(preview[0]?.length ?? 0)} scores
                            </span>
                        </div>
                        <div className="ar-attention-matrix" role="table" aria-label="Token attention score matrix">
                            <div className="ar-attention-header" style={matrixGridStyle} aria-hidden="true">
                                <span />
                                {tokens.map((token, index) => (
                                    <span key={`column-${token}-${index}`} title={token}>{token.replace("Ġ", " ")}</span>
                                ))}
                            </div>
                            {preview.map((row, rowIndex) => (
                                <div className="ar-attention-row" style={matrixGridStyle} role="row" key={`row-${rowIndex}`}>
                                    <span
                                        className="ar-attention-row-token"
                                        role="rowheader"
                                        title={tokens[rowIndex] ?? `Token ${rowIndex + 1}`}
                                    >
                                        {(tokens[rowIndex] ?? `Token ${rowIndex + 1}`).replace("Ġ", " ")}
                                    </span>
                                    {(Array.isArray(row) ? row : []).map((value, columnIndex) => {
                                        const numericValue = Number(value) || 0;
                                        const normalized = (numericValue + maxAbsValue) / (2 * maxAbsValue);
                                        const hue = numericValue < 0 ? 258 : 158;
                                        const lightness = 96 - normalized * 18;
                                        return (
                                            <span
                                                className="ar-attention-score"
                                                role="cell"
                                                key={`score-${rowIndex}-${columnIndex}`}
                                                style={{backgroundColor: `hsl(${hue} 58% ${lightness}%)`}}
                                                title={`${tokens[rowIndex] ?? `Token ${rowIndex + 1}`} → ${tokens[columnIndex] ?? `Token ${columnIndex + 1}`}: ${numericValue.toFixed(4)}`}
                                            >
                                                {numericValue.toFixed(1)}
                                            </span>
                                        );
                                    })}
                                </div>
                            ))}
                        </div>
                    </>
                ) : (
                    <p className="ar-no-preview">The model did not include a preview for attention scores.</p>
                )}
            </div>
        </details>
    );
};

const AutoRegressive = () => {
    const {csrf} = useAuth();
    const [query, setQuery] = useState(STARTER_QUERY);
    const [topK, setTopK] = useState(10);
    const [predictionResult, setPredictionResult] = useState(null);
    const [qkvResult, setQkvResult] = useState(null);
    const [loading, setLoading] = useState(false);
    const [error, setError] = useState("");
    const [activeTab, setActiveTab] = useState("prompt");
    const [responseMode, setResponseMode] = useState("predictions");

    const handleSubmit = (event) => {
        event.preventDefault();
        const cleanedQuery = query.trim();
        if (!cleanedQuery || loading) return;

        setLoading(true);
        setError("");
        if (responseMode === "predictions") setPredictionResult(null);
        else setQkvResult(null);

        const endpoint = responseMode === "predictions"
            ? "/autoregressive/predict"
            : "/autoregressive/generateQKV";
        const requestBody = responseMode === "predictions"
            ? {query: cleanedQuery, topk: Number(topK)}
            : {query: cleanedQuery, topk: Number(topK)};

        callApi(
            "POST",
            endpoint,
            requestBody,
            null,
            (response) => {
                setLoading(false);
                const payload = response?.data && typeof response.data === "object"
                    ? response.data
                    : response;
                if (response?.status === false) {
                    setError(response?.message || "The model couldn't process the prompt. Please try again.");
                    return;
                }
                if (!payload || typeof payload !== "object") {
                    setError("The model returned an unexpected response. Please try again.");
                    return;
                }
                if (responseMode === "predictions") {
                    setPredictionResult(payload);
                    setActiveTab("predictions");
                } else {
                    setQkvResult(payload);
                    setActiveTab("qkv");
                }
            },
            csrf,
            (requestError) => {
                setLoading(false);
                setError(requestError.message || "Something went wrong while contacting the model.");
            }
        );
    };

    const result = predictionResult;
    const predictions = Array.isArray(result?.predictions) ? result.predictions : [];
    const maxProbability = Math.max(...predictions.map((prediction) => Number(prediction.probability) || 0), 1);
    const tokenNames = Array.isArray(result?.tokens) ? result.tokens : [];
    const tokenIds = Array.isArray(result?.tokenIds) ? result.tokenIds : [];
    const embeddingShapes = result?.embeddings || {};
    const attention = result?.attention || {};
    const embeddingTypes = [
        ["Token embedding", {
            dimensions: embeddingShapes.tokenEmbeddingShape,
            preview: result?.token_embedding?.preview
        }],
        ["Position embedding", {
            dimensions: embeddingShapes.positionalEmbeddingShape,
            preview: result?.positional_embedding?.preview
        }],
        ["Combined embedding", {
            dimensions: embeddingShapes.combinedEmbeddingShape,
            preview: result?.combined_embedding?.preview
        }],
        ["Query attention", {
            dimensions: attention.queryShape,
            preview: attention.queryPreview
        }],
        ["Key attention", {
            dimensions: attention.keyShape,
            preview: attention.keyPreview
        }],
        ["Value attention", {
            dimensions: attention.valueShape,
            preview: attention.valuePreview
        }]
    ].filter(([, embedding]) => embedding?.dimensions || embedding?.preview);
    const vectorDimensions = embeddingShapes.combinedEmbeddingShape?.[2]
        || attention.queryShape?.[2]
        || 768;
    const qkvTokens = Array.isArray(qkvResult?.tokens) ? qkvResult.tokens : [];
    const qkvTokenIds = Array.isArray(qkvResult?.tokenIds) ? qkvResult.tokenIds : [];
    const qkvAttention = qkvResult?.attention || {};
    const qkvEmbeddings = qkvResult?.embeddings || {};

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

            <div className="ar-tabs" role="tablist" aria-label="Auto-regressive workspace">
                <button
                    id="ar-tab-prompt"
                    type="button"
                    role="tab"
                    aria-selected={activeTab === "prompt"}
                    aria-controls="ar-prompt-panel"
                    tabIndex={activeTab === "prompt" ? 0 : -1}
                    className={activeTab === "prompt" ? "is-active" : ""}
                    onClick={() => setActiveTab("prompt")}
                >
                    <WandSparkles size={15} aria-hidden="true" />
                    Prompt
                </button>
                <button
                    id="ar-tab-predictions"
                    type="button"
                    role="tab"
                    aria-selected={activeTab === "predictions"}
                    aria-controls="ar-predictions-panel"
                    tabIndex={activeTab === "predictions" ? 0 : -1}
                    className={activeTab === "predictions" ? "is-active" : ""}
                    onClick={() => setActiveTab("predictions")}
                >
                    <Cpu size={15} aria-hidden="true" />
                    Predictions
                    {predictionResult && <span className="ar-ready-dot" aria-label="Prediction response available" />}
                </button>
                <button
                    id="ar-tab-qkv"
                    type="button"
                    role="tab"
                    aria-selected={activeTab === "qkv"}
                    aria-controls="ar-qkv-panel"
                    tabIndex={activeTab === "qkv" ? 0 : -1}
                    className={activeTab === "qkv" ? "is-active" : ""}
                    onClick={() => setActiveTab("qkv")}
                >
                    <Braces size={15} aria-hidden="true" />
                    QKV Attention
                    {qkvResult && <span className="ar-ready-dot" aria-label="QKV response available" />}
                </button>
            </div>

            {activeTab === "prompt" && (
                <div id="ar-prompt-panel" role="tabpanel" aria-labelledby="ar-tab-prompt">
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

                <div className="ar-response-mode" aria-label="Choose endpoint">
                    <button
                        type="button"
                        className={responseMode === "predictions" ? "is-active" : ""}
                        onClick={() => setResponseMode("predictions")}
                        disabled={loading}
                    >
                        <span>POST</span>
                        /autoregressive/predict
                    </button>
                    <button
                        type="button"
                        className={responseMode === "qkv" ? "is-active" : ""}
                        onClick={() => setResponseMode("qkv")}
                        disabled={loading}
                    >
                        <span>POST</span>
                        /autoregressive/generateQKV
                    </button>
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
                        <span className="ar-range-note">1–50 tokens</span>
                    </div>
                    <div className="ar-form-actions">
                        <span className="ar-api-hint">
                            <span className="ar-method">POST</span>
                            {responseMode === "predictions" ? "/autoregressive/predict" : "/autoregressive/generateQKV"}
                        </span>
                        <button className="ar-run-button" type="submit" disabled={loading || !query.trim()}>
                            {loading ? <LoaderCircle className="ar-spinner" size={16} aria-hidden="true" /> : <Sparkles size={15} aria-hidden="true" />}
                            {loading ? "Generating..." : responseMode === "predictions" ? "Generate predictions" : "Generate QKV attention"}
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
                </div>
            )}

            {activeTab === "predictions" && (
                <div id="ar-predictions-panel" role="tabpanel" aria-labelledby="ar-tab-predictions">
            {!result && !loading && !error && (
                <section className="ar-empty-state">
                    <div className="ar-empty-art" aria-hidden="true"><span className="ar-empty-spark"><Cpu size={22} /></span></div>
                    <h3>No response yet</h3>
                    <p>Enter a prompt and generate predictions to view the model response here.</p>
                    <button className="ar-example-button" type="button" onClick={() => setActiveTab("prompt")}>
                        Go to prompt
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
                            setPredictionResult(null);
                            setError("");
                            setActiveTab("prompt");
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
                            <span className="ar-vector-dimensions">{vectorDimensions} <small>dimensions</small></span>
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
            )}

            {activeTab === "qkv" && (
                <div id="ar-qkv-panel" role="tabpanel" aria-labelledby="ar-tab-qkv">
                    {error && (
                        <div className="ar-error" role="alert">
                            <span className="ar-error-mark">!</span>
                            <span>{error}</span>
                            <button type="button" onClick={handleSubmit}>Try again</button>
                        </div>
                    )}
                    {!qkvResult && !loading && !error && (
                        <section className="ar-empty-state">
                            <div className="ar-empty-art" aria-hidden="true">
                                <span className="ar-empty-spark"><Braces size={22} /></span>
                            </div>
                            <h3>No QKV response yet</h3>
                            <p>Choose <strong>generateQKV</strong> on the Prompt tab to inspect GPT-2 embeddings and attention vectors.</p>
                            <button className="ar-example-button" type="button" onClick={() => {
                                setResponseMode("qkv");
                                setActiveTab("prompt");
                            }}>
                                Go to QKV prompt
                            </button>
                        </section>
                    )}

                    {loading && (
                        <div className="ar-loading-state" role="status" aria-live="polite">
                            <span className="ar-loading-icon"><LoaderCircle className="ar-spinner" size={19} aria-hidden="true" /></span>
                            <span><strong>Inspecting attention</strong><small>GPT-2 is generating the query, key, and value vectors...</small></span>
                        </div>
                    )}

                    {qkvResult && (
                        <div className="ar-qkv-layout">
                            <section className="ar-result-card ar-qkv-summary">
                                <div className="ar-results-heading">
                                    <div>
                                        <p className="ar-section-eyebrow"><Braces size={13} aria-hidden="true" /> QKV RESPONSE</p>
                                        <h3>Embedding &amp; attention vectors</h3>
                                        <p className="ar-result-description">
                                            Generated for <strong>“{qkvResult.query || query.trim()}”</strong>
                                        </p>
                                    </div>
                                    <span className="ar-result-model">{qkvResult.model || "GPT-2"} <span className="ar-success-dot" /> ready</span>
                                </div>

                                <div className="ar-token-strip">
                                    <div className="ar-subsection-heading">
                                        <span>INPUT TOKENS</span>
                                        <span>{qkvTokens.length} tokens</span>
                                    </div>
                                    <div className="ar-token-list">
                                        {qkvTokens.map((token, index) => (
                                            <span className="ar-token-chip" key={`${token}-${index}`}>
                                                <code>{token}</code>
                                                {qkvTokenIds[index] !== undefined && <small>{qkvTokenIds[index]}</small>}
                                            </span>
                                        ))}
                                    </div>
                                </div>

                                <div className="ar-shape-grid">
                                    {[
                                        ["Token embedding", qkvEmbeddings.tokenEmbeddingShape],
                                        ["Position embedding", qkvEmbeddings.positionalEmbeddingShape],
                                        ["Combined embedding", qkvEmbeddings.combinedEmbeddingShape],
                                        ["Query", qkvAttention.queryShape],
                                        ["Key", qkvAttention.keyShape],
                                        ["Value", qkvAttention.valueShape],
                                        ["Attention scores", qkvAttention.attentionScoreShape]
                                    ].map(([label, shape]) => (
                                        <div className="ar-shape-item" key={label}>
                                            <span>{label}</span>
                                            <strong>{Array.isArray(shape) ? shape.join(" × ") : "Not returned"}</strong>
                                        </div>
                                    ))}
                                </div>

                                <button className="ar-run-again" type="button" onClick={() => {
                                    setQkvResult(null);
                                    setError("");
                                    setResponseMode("qkv");
                                    setActiveTab("prompt");
                                }}>
                                    <RotateCcw size={14} aria-hidden="true" /> Adjust prompt &amp; run again
                                </button>
                            </section>

                            <section className="ar-result-card ar-embeddings-section">
                                <div className="ar-embeddings-heading">
                                    <div className="ar-heading-icon ar-heading-icon-blue"><Braces size={17} aria-hidden="true" /></div>
                                    <div>
                                        <h3>QKV attention previews</h3>
                                        <p>Inspect the first returned vector values for each token.</p>
                                    </div>
                                </div>
                                <div className="ar-embedding-list">
                                    <AttentionScorePreview
                                        attention={qkvAttention}
                                        tokens={qkvTokens}
                                    />
                                    {[
                                        ["Query vector", {dimensions: qkvAttention.queryShape, preview: qkvAttention.queryPreview}],
                                        ["Key vector", {dimensions: qkvAttention.keyShape, preview: qkvAttention.keyPreview}],
                                        ["Value vector", {dimensions: qkvAttention.valueShape, preview: qkvAttention.valuePreview}]
                                    ].filter(([, vector]) => vector.dimensions || vector.preview).map(([title, vector]) => (
                                        <EmbeddingPreview
                                            key={title}
                                            title={title}
                                            embedding={vector}
                                            tokens={qkvTokens}
                                        />
                                    ))}
                                </div>
                            </section>
                        </div>
                    )}
                </div>
            )}
        </div>
    );
};

export default AutoRegressive;
