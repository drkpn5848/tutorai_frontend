import {useEffect, useRef, useState} from "react";
import {
    Hash,
    Lightbulb,
    LoaderCircle,
    MessageCircle,
    RotateCcw,
    Send,
    Sparkles,
    Zap
} from "lucide-react";
import {callApi, callApiStream} from "../api";
import {useAuth} from "../context/AuthContext";
import "./AITutor.css";

const renderInlineMarkdown = (text) => text.split(/(\*\*[^*]+\*\*|`[^`]+`|\*[^*\n]+\*)/g).map((part, index) => {
    if (part.startsWith("**") && part.endsWith("**")) {
        return <strong key={index}>{part.slice(2, -2)}</strong>;
    }
    if (part.startsWith("`") && part.endsWith("`")) {
        return <code key={index}>{part.slice(1, -1)}</code>;
    }
    if (part.startsWith("*") && part.endsWith("*")) {
        return <em key={index}>{part.slice(1, -1)}</em>;
    }
    return part;
});

const renderTutorResponse = (content) => content.split(/\r?\n/).map((line, index) => {
    const heading = line.match(/^#{1,3}\s+(.+)/);
    const bullet = line.match(/^\s*[-*]\s+(.+)/);
    const numberedItem = line.match(/^\s*(\d+)\.\s+(.+)/);

    if (heading) {
        return <span className="tutor-answer-heading" key={index}>{renderInlineMarkdown(heading[1])}</span>;
    }
    if (bullet) {
        return <span className="tutor-answer-list-line" key={index}><span aria-hidden="true">•</span>{renderInlineMarkdown(bullet[1])}</span>;
    }
    if (numberedItem) {
        return <span className="tutor-answer-list-line" key={index}><span aria-hidden="true">{numberedItem[1]}.</span>{renderInlineMarkdown(numberedItem[2])}</span>;
    }
    return <span className="tutor-answer-line" key={index}>{line ? renderInlineMarkdown(line) : <br />}</span>;
});

const TokenizationResults = ({data}) => {
    const analysis = data.analyzeToken;
    const economics = data.tokeneconomics;
    const usageItems = [
        ["Input", economics.usage.input_tokens],
        ["Output", economics.usage.output_tokens],
        ["Total", economics.usage.total_tokens]
    ];
    const costItems = [
        ["Input", economics.cost.input_cost],
        ["Output", economics.cost.output_cost],
        ["Total", economics.cost.total_cost]
    ];
    const formatCost = (amount) => `${economics.cost.currency} ${amount.toFixed(6)}`;

    return (
        <div className="tutor-tokenization-results">
            <div className="tutor-tokenization-summary">
                <span className="tutor-tokenization-language">{analysis.language}</span>
                <span className="tutor-tokenization-query">{analysis.query_text}</span>
            </div>
            <div className="tutor-tokenizer-grid">
                {Object.entries(analysis.results).map(([name, result]) => (
                    <section className="tutor-tokenizer-card" key={name}>
                        <header className="tutor-tokenizer-card-header">
                            <div>
                                <h4>{name}</h4>
                                <code>{result.tokenizer}</code>
                            </div>
                            <span className="tutor-token-count">
                                {typeof result.token_count === "number" ? result.token_count : result.tokens.length}
                                <small>tokens</small>
                            </span>
                        </header>
                        <div className="tutor-token-list" aria-label={`${name} tokens`}>
                            {result.tokens.map((token, index) => (
                                <span className="tutor-token-item" key={`${token}-${index}`}>
                                    <code>{token}</code>
                                    {result.token_ids[index] !== undefined && (
                                        <small>ID {result.token_ids[index]}</small>
                                    )}
                                </span>
                            ))}
                        </div>
                    </section>
                ))}
            </div>
            <section className="tutor-economics-card" aria-label="Token economics">
                <header className="tutor-economics-header">
                    <div>
                        <h4>Token economics</h4>
                        <span>{data.model}</span>
                    </div>
                    <span className={`tutor-pricing-status${economics.cost.pricing_configured ? " is-configured" : ""}`}>
                        {economics.cost.pricing_configured ? "Pricing configured" : "Pricing not configured"}
                    </span>
                </header>
                <div className="tutor-economics-grid">
                    <div className="tutor-economics-metric">
                        <h5>Usage</h5>
                        {usageItems.map(([label, amount]) => (
                            <div className="tutor-economics-row" key={label}>
                                <span>{label}</span>
                                <strong>{amount.toLocaleString()} tokens</strong>
                            </div>
                        ))}
                    </div>
                    <div className="tutor-economics-metric">
                        <h5>Cost</h5>
                        {costItems.map(([label, amount]) => (
                            <div className="tutor-economics-row" key={label}>
                                <span>{label}</span>
                                <strong>{formatCost(amount)}</strong>
                            </div>
                        ))}
                    </div>
                    <div className="tutor-economics-metric tutor-context-metric">
                        <h5>Context</h5>
                        <div className="tutor-economics-row">
                            <span>Window</span>
                            <strong>{economics.context.context_window.toLocaleString()} tokens</strong>
                        </div>
                        <div className="tutor-economics-row">
                            <span>Utilization</span>
                            <strong>{economics.context.utilization_percentage}%</strong>
                        </div>
                        <span className={`tutor-context-fit${economics.context.fits_context ? " is-fit" : ""}`}>
                            {economics.context.fits_context ? "Fits context window" : "Exceeds context window"}
                        </span>
                    </div>
                </div>
            </section>
        </div>
    );
};

const AITutor = () => {
    const {csrf} = useAuth();
    const [query, setQuery] = useState("");
    const [language, setLanguage] = useState("English");
    const [activeTab, setActiveTab] = useState("standard");
    const [standardMessages, setStandardMessages] = useState([]);
    const [streamMessages, setStreamMessages] = useState([]);
    const [tokenizationMessages, setTokenizationMessages] = useState([]);
    const [standardLoading, setStandardLoading] = useState(false);
    const [streamLoading, setStreamLoading] = useState(false);
    const [tokenizationLoading, setTokenizationLoading] = useState(false);
    const [standardError, setStandardError] = useState("");
    const [streamError, setStreamError] = useState("");
    const [tokenizationError, setTokenizationError] = useState("");
    const conversationRef = useRef(null);
    const streamAbortRef = useRef(null);
    const streamRevealRef = useRef(null);
    const scrollTimeoutRef = useRef(null);
    const tokenizationRequestRef = useRef(false);
    const messages = activeTab === "stream"
        ? streamMessages
        : activeTab === "tokenization" ? tokenizationMessages : standardMessages;
    const isLoading = activeTab === "stream"
        ? streamLoading
        : activeTab === "tokenization" ? tokenizationLoading : standardLoading;
    const error = activeTab === "stream"
        ? streamError
        : activeTab === "tokenization" ? tokenizationError : standardError;

    useEffect(() => {
        if (scrollTimeoutRef.current !== null) return;
        scrollTimeoutRef.current = window.setTimeout(() => {
            const conversation = conversationRef.current;
            if (conversation) conversation.scrollTop = conversation.scrollHeight;
            scrollTimeoutRef.current = null;
        }, 80);
    }, [messages, isLoading]);

    useEffect(() => () => {
        streamAbortRef.current?.abort();
        if (streamRevealRef.current !== null) {
            window.clearInterval(streamRevealRef.current);
        }
        if (scrollTimeoutRef.current !== null) {
            window.clearTimeout(scrollTimeoutRef.current);
        }
    }, []);

    const fetchTokenEconomics = () => {
        if (tokenizationRequestRef.current) return;
        tokenizationRequestRef.current = true;
        setTokenizationError("");
        setTokenizationLoading(true);
        callApi(
            "GET",
            "/gemini/tokeneconomics",
            null,
            null,
            (response) => {
                tokenizationRequestRef.current = false;
                setTokenizationLoading(false);
                const data = response?.data;
                if (!response?.status || !data?.analyzeToken?.results || !data.tokeneconomics) {
                    setTokenizationError(response?.message || "Token economics couldn't be loaded. Please try again.");
                    return;
                }
                setTokenizationMessages([
                    {id: `${Date.now()}-token-economics`, role: "assistant", data}
                ]);
            },
            csrf,
            (requestError) => {
                tokenizationRequestRef.current = false;
                setTokenizationLoading(false);
                setTokenizationError(requestError.message || "Something went wrong. Please try again.");
            }
        );
    };

    const askTutor = (question, mode = activeTab) => {
        const cleanedQuestion = question.trim();
        const modeIsLoading = mode === "stream" ? streamLoading : standardLoading;
        if (!cleanedQuestion || modeIsLoading) return;

        setQuery("");
        if (mode === "stream") {
            const messageIndex = streamMessages.length;
            const answerId = `stream-answer-${messageIndex}`;
            setStreamMessages((currentMessages) => [
                ...currentMessages,
                {id: `stream-question-${messageIndex}`, role: "user", content: cleanedQuestion},
                {id: answerId, role: "assistant", content: ""}
            ]);
            setStreamError("");
            setStreamLoading(true);

            const controller = new AbortController();
            streamAbortRef.current = controller;
            let pendingChunks = [];
            let currentChunk = [];
            let currentChunkIndex = 0;
            let displayedContent = "";
            let requestFinished = false;
            let receivedAnyText = false;

            streamRevealRef.current = window.setInterval(() => {
                let revealedCharacters = 0;
                while (revealedCharacters < 4) {
                    if (currentChunkIndex >= currentChunk.length) {
                        currentChunk = pendingChunks.shift() || [];
                        currentChunkIndex = 0;
                        if (currentChunk.length === 0) break;
                    }
                    displayedContent += currentChunk[currentChunkIndex];
                    currentChunkIndex += 1;
                    revealedCharacters += 1;
                }

                if (revealedCharacters > 0) {
                    setStreamMessages((currentMessages) => currentMessages.map((message) =>
                        message.id === answerId ? {...message, content: displayedContent} : message
                    ));
                }

                const hasPendingText = currentChunkIndex < currentChunk.length || pendingChunks.length > 0;
                if (requestFinished && !hasPendingText) {
                    window.clearInterval(streamRevealRef.current);
                    streamRevealRef.current = null;
                    if (!controller.signal.aborted) setStreamLoading(false);
                }
            }, 16);

            callApiStream(
                "/gemini/stream/ai",
                {query: cleanedQuestion, language},
                csrf,
                (chunk) => {
                    receivedAnyText = receivedAnyText || chunk.length > 0;
                    pendingChunks.push(Array.from(chunk));
                },
                controller.signal
            ).catch((requestError) => {
                if (requestError.name !== "AbortError") {
                    if (!receivedAnyText) {
                        setStreamMessages((currentMessages) => currentMessages.filter((message) => message.id !== answerId));
                    }
                    setStreamError(requestError.message || "The tutor couldn't finish the response. Please try again.");
                }
            }).finally(() => {
                if (streamAbortRef.current === controller) streamAbortRef.current = null;
                requestFinished = true;
            });
            return;
        }

        setStandardMessages((currentMessages) => [
            ...currentMessages,
            {id: `${Date.now()}-question`, role: "user", content: cleanedQuestion}
        ]);
        setStandardError("");
        setStandardLoading(true);
        callApi(
            "POST",
            "/gemini/ai",
            {query: cleanedQuestion, language},
            null,
            (data) => {
                setStandardLoading(false);
                if (!data?.status || typeof data.response !== "string") {
                    setStandardError(data?.message || "The tutor couldn't answer just now. Please try again.");
                    return;
                }
                setStandardMessages((currentMessages) => [
                    ...currentMessages,
                    {id: `${Date.now()}-answer`, role: "assistant", content: data.response}
                ]);
            },
            csrf,
            (requestError) => {
                setStandardLoading(false);
                setStandardError(requestError.message || "Something went wrong. Please try again.");
            }
        );
    };

    const handleSubmit = (event) => {
        event.preventDefault();
        askTutor(query);
    };

    const startNewChat = () => {
        if (activeTab === "stream") {
            setStreamMessages([]);
            setStreamError("");
        } else if (activeTab === "tokenization") {
            setTokenizationMessages([]);
            setTokenizationError("");
        } else {
            setStandardMessages([]);
            setStandardError("");
        }
        setQuery("");
    };

    const handleTabKeyDown = (event) => {
        if (event.key !== "ArrowLeft" && event.key !== "ArrowRight") return;
        event.preventDefault();
        const tabs = ["standard", "stream", "tokenization"];
        const currentIndex = tabs.indexOf(activeTab);
        const direction = event.key === "ArrowRight" ? 1 : -1;
        const nextTab = tabs[(currentIndex + direction + tabs.length) % tabs.length];
        setActiveTab(nextTab);
        if (nextTab === "tokenization") fetchTokenEconomics();
        document.getElementById(`tutor-tab-${nextTab}`)?.focus();
    };

    return (
        <div className="ai-tutor-page">
            <section className="tutor-intro">
                <div>
                    <p className="tutor-eyebrow"><Sparkles size={14} aria-hidden="true" /> YOUR PERSONAL STUDY PARTNER</p>
                    <h2>Big questions, <span>clear answers.</span></h2>
                    <p className="tutor-intro-copy">
                        Ask anything you’re learning. Get a thoughtful explanation, then keep exploring at your own pace.
                    </p>
                </div>
                <div className="tutor-intro-badge">
                    <span className="tutor-status-dot" />
                    Ready when you are
                </div>
            </section>

            <div className="tutor-workspace">
                <div className="tutor-chat-column">
                    <div className="tutor-mode-tabs" role="tablist" aria-label="Tutor response mode" onKeyDown={handleTabKeyDown}>
                        <button
                            id="tutor-tab-standard"
                            type="button"
                            role="tab"
                            aria-selected={activeTab === "standard"}
                            aria-controls="tutor-chat-panel"
                            tabIndex={activeTab === "standard" ? 0 : -1}
                            className={activeTab === "standard" ? "is-active" : ""}
                            onClick={() => setActiveTab("standard")}
                        >
                            <MessageCircle size={15} aria-hidden="true" />
                            Standard answer
                        </button>
                        <button
                            id="tutor-tab-stream"
                            type="button"
                            role="tab"
                            aria-selected={activeTab === "stream"}
                            aria-controls="tutor-chat-panel"
                            tabIndex={activeTab === "stream" ? 0 : -1}
                            className={activeTab === "stream" ? "is-active" : ""}
                            onClick={() => setActiveTab("stream")}
                        >
                            <Zap size={15} aria-hidden="true" />
                            Streaming answer
                            <span className="tutor-live-indicator" aria-hidden="true" />
                        </button>
                        <button
                            id="tutor-tab-tokenization"
                            type="button"
                            role="tab"
                            aria-selected={activeTab === "tokenization"}
                            aria-controls="tutor-chat-panel"
                            tabIndex={activeTab === "tokenization" ? 0 : -1}
                            className={activeTab === "tokenization" ? "is-active" : ""}
                            onClick={() => {
                                setActiveTab("tokenization");
                                fetchTokenEconomics();
                            }}
                        >
                            <Hash size={15} aria-hidden="true" />
                            Tokenization
                        </button>
                    </div>

                <section className="tutor-chat-card" id="tutor-chat-panel" role="tabpanel" aria-labelledby={`tutor-tab-${activeTab}`} aria-label="AI tutor chat">
                    <header className="tutor-chat-header">
                        <div className="tutor-chat-identity">
                            <span className="tutor-bot-avatar"><Sparkles size={19} aria-hidden="true" /></span>
                            <div>
                                <h3>Your AI Tutor</h3>
                                <p><span className="tutor-online-dot" />{activeTab === "stream"
                                    ? "Answers appear as they’re generated"
                                    : activeTab === "tokenization" ? "Tokenizer analysis and token economics" : "Here to help you learn"}</p>
                            </div>
                        </div>
                        <button
                            className="tutor-reset-button"
                            type="button"
                            onClick={activeTab === "tokenization" ? fetchTokenEconomics : startNewChat}
                            disabled={isLoading || messages.length === 0}
                        >
                            <RotateCcw size={15} aria-hidden="true" />
                            <span>{activeTab === "tokenization" ? "Refresh" : "New chat"}</span>
                        </button>
                    </header>

                    <div
                        ref={conversationRef}
                        className={`tutor-conversation${messages.length ? " has-messages" : ""}`}
                        aria-live={activeTab === "stream" ? "off" : "polite"}
                    >
                        {(messages.length > 0 || isLoading) && (
                            <div className="tutor-message-list">
                                {messages.map((message) => (
                                    <article className={`tutor-message is-${message.role}`} key={message.id}>
                                        {message.role === "assistant" && (
                                            <span className="tutor-message-avatar"><Sparkles size={14} aria-hidden="true" /></span>
                                        )}
                                        <div className="tutor-message-content">
                                            {message.role === "assistant" && <span className="tutor-message-author">AI Tutor</span>}
                                            {message.role === "assistant" && activeTab === "tokenization"
                                                ? <TokenizationResults data={message.data} />
                                                : message.role === "assistant" && activeTab === "stream" && isLoading && message === messages[messages.length - 1]
                                                ? <p>{renderTutorResponse(message.content)}<span className="tutor-stream-cursor" aria-hidden="true" /></p>
                                                : <p>{message.role === "assistant" ? renderTutorResponse(message.content) : message.content}</p>}
                                        </div>
                                    </article>
                                ))}
                                {isLoading && (activeTab !== "stream" || !messages[messages.length - 1]?.content) && (
                                    <div className="tutor-thinking" role="status">
                                        <span className="tutor-message-avatar"><Sparkles size={14} aria-hidden="true" /></span>
                                        <span className="tutor-thinking-dots"><i /><i /><i /></span>
                                        <span>Thinking through it...</span>
                                    </div>
                                )}
                            </div>
                        )}
                    </div>

                    {error && <p className="tutor-error" role="alert">{error}</p>}

                    {activeTab !== "tokenization" && <form className="tutor-composer" onSubmit={handleSubmit}>
                        <div className="tutor-language-picker">
                            <label htmlFor="tutor-language">Response language</label>
                            <select
                                id="tutor-language"
                                value={language}
                                onChange={(event) => setLanguage(event.target.value)}
                                disabled={isLoading}
                            >
                                <option value="English">English</option>
                                <option value="Telugu">Telugu</option>
                                <option value="Tamil">Tamil</option>
                                <option value="Hindi">Hindi</option>
                            </select>
                        </div>
                        <label className="tutor-visually-hidden" htmlFor="tutor-question">Ask your AI tutor</label>
                        <textarea
                            id="tutor-question"
                            value={query}
                            onChange={(event) => setQuery(event.target.value)}
                            onKeyDown={(event) => {
                                if (event.key === "Enter" && !event.shiftKey) {
                                    event.preventDefault();
                                    handleSubmit(event);
                                }
                            }}
                            placeholder={activeTab === "stream"
                                ? "Ask a question and watch the answer take shape..."
                                : "Ask a question or describe what you’re working on..."}
                            rows={2}
                            maxLength={2000}
                            disabled={isLoading}
                        />
                        <div className="tutor-composer-footer">
                            <span><Lightbulb size={14} aria-hidden="true" /> Tip: be specific for a more helpful answer</span>
                            <div>
                                <span className="tutor-character-count">{query.length}/2000</span>
                                <button className="tutor-send-button" type="submit" disabled={!query.trim() || isLoading}>
                                    {isLoading
                                        ? <LoaderCircle className="tutor-spinner" size={16} aria-hidden="true" />
                                        : <Send size={15} aria-hidden="true" />}
                                    <span>Ask tutor</span>
                                </button>
                            </div>
                        </div>
                    </form>}
                    {activeTab !== "tokenization" && <p className="tutor-privacy-note">
                        {activeTab === "stream" ? "Streaming response · " : ""}
                        AI can make mistakes. Double-check important information.
                    </p>}
                </section>
                </div>
            </div>
        </div>
    );
};

export default AITutor;
