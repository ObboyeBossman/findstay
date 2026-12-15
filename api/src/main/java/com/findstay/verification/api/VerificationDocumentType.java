package com.findstay.verification.api;

/** Matches {@code verification.verification_document.document_type}. */
public enum VerificationDocumentType {
    GHANA_CARD_FRONT,
    GHANA_CARD_BACK,
    /** Legacy single-file Ghana Card document type (retained for historical rows). */
    GHANA_CARD,
    /** Legacy ownership proof document type (retained for historical rows). */
    OWNERSHIP_PROOF,
    /** Legacy GTA licence document type (retained for historical rows). */
    GTA_LICENCE
}
