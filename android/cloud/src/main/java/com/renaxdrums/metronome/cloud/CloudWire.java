package com.renaxdrums.metronome.cloud;

/** Pure bounded UTF-16 framing rules; no Android or Firebase dependencies. */
final class CloudWire {
    static final int REQUEST_LIMIT = 4 * 1024 * 1024;
    static final int RESPONSE_LIMIT = 8 * 1024 * 1024;
    static final int CHUNK = 32768;
    static final int FRAME_LIMIT = 200000;

    static void require(boolean valid) { if (!valid) throw new IllegalArgumentException("cloud/invalid-request"); }
    static boolean id(String value) { return value != null && value.matches("[A-Za-z0-9_-]{1,80}"); }

    static final class Assembly {
        final String id;
        private final int length;
        private final StringBuilder data;
        private int sequence;
        Assembly(String id, int length) {
            require(id(id) && length > 0 && length <= REQUEST_LIMIT);
            this.id = id;
            this.length = length;
            this.data = new StringBuilder(Math.min(length, CHUNK));
        }
        void chunk(String id, int seq, String chunk) {
            int remaining = length - data.length();
            require(this.id.equals(id) && seq == sequence + 1 && chunk != null
                    && !chunk.isEmpty() && chunk.length() <= CHUNK
                    && chunk.length() <= remaining
                    && (chunk.length() == remaining || chunk.length() >= CHUNK - 1));
            require(data.length() == 0 || !Character.isHighSurrogate(data.charAt(data.length()-1))
                    || !Character.isLowSurrogate(chunk.charAt(0)));
            data.append(chunk);
            sequence = seq;
        }
        String finish(String id, int seq) {
            require(this.id.equals(id) && seq == sequence + 1 && data.length() == length);
            return data.toString();
        }
    }
    static int nextEnd(String data, int start) {
        require(start >= 0 && start < data.length());
        int end = Math.min(start + CHUNK, data.length());
        if (end < data.length() && Character.isHighSurrogate(data.charAt(end - 1))
                && Character.isLowSurrogate(data.charAt(end))) end--;
        return end;
    }

    /** Scan before JSONObject parsing; payload values are strings and need no deep tree. */
    static void boundedJson(String data, int limit, int maxDepth) {
        require(data != null && data.length() > 0 && data.length() <= limit);
        int depth = 0;
        boolean quoted = false, escaped = false;
        for (int i = 0; i < data.length(); i++) {
            char c = data.charAt(i);
            if (quoted) {
                if (escaped) escaped = false;
                else if (c == '\\') escaped = true;
                else if (c == '"') quoted = false;
                else require(c >= 32);
            } else if (c == '"') quoted = true;
            else if (c == '{' || c == '[') { depth++; require(depth <= maxDepth); }
            else if (c == '}' || c == ']') { depth--; require(depth >= 0); }
            else require(c >= 32 || c == '\t' || c == '\r' || c == '\n');
        }
        require(!quoted && !escaped && depth == 0);
    }
}
