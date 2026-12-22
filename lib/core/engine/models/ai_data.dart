class BookCitation {
  final String bookId;
  final String bookTitle;
  final String author;
  final String chapter;
  final int pageNumber;
  final String? shloka;
  final String translation;
  final String? commentary;
  final double relevanceScore;
  final List<String> disagreements;

  BookCitation({
    required this.bookId,
    required this.bookTitle,
    required this.author,
    required this.chapter,
    required this.pageNumber,
    this.shloka,
    required this.translation,
    this.commentary,
    this.relevanceScore = 1.0,
    this.disagreements = const [],
  });

  Map<String, dynamic> toJson() => {
        'bookId': bookId,
        'bookTitle': bookTitle,
        'author': author,
        'chapter': chapter,
        'pageNumber': pageNumber,
        if (shloka != null) 'shloka': shloka,
        'translation': translation,
        if (commentary != null) 'commentary': commentary,
        'relevanceScore': relevanceScore,
        if (disagreements.isNotEmpty) 'disagreements': disagreements,
      };

  factory BookCitation.fromJson(Map<String, dynamic> json) => BookCitation(
        bookId: json['bookId'] as String? ?? '',
        bookTitle: json['bookTitle'] as String? ?? 'Vedic Scripture',
        author: json['author'] as String? ?? 'Classical Sage',
        chapter: json['chapter'] as String? ?? '',
        pageNumber: json['pageNumber'] as int? ?? 1,
        shloka: json['shloka'] as String?,
        translation: json['translation'] as String? ?? '',
        commentary: json['commentary'] as String?,
        relevanceScore: (json['relevanceScore'] as num?)?.toDouble() ?? 1.0,
        disagreements: (json['disagreements'] as List<dynamic>?)
                ?.map((e) => e.toString())
                .toList() ??
            [],
      );
}

class AstroBabaResponse {
  final String answer;
  final String confidence;
  final List<String> actions;
  final List<String> warnings;
  final List<BookCitation> citations;
  final bool evidenceAvailable;
  final List<String> disagreements;
  final List<String> followUpQuestions;
  final String? language;
  final Map<String, dynamic>? uncertaintyFlags;
  final String? conversationId;
  final List<Map<String, dynamic>>? reusedMemories;

  AstroBabaResponse({
    required this.answer,
    required this.confidence,
    required this.actions,
    required this.warnings,
    this.citations = const [],
    this.evidenceAvailable = true,
    this.disagreements = const [],
    this.followUpQuestions = const [],
    this.language,
    this.uncertaintyFlags,
    this.conversationId,
    this.reusedMemories,
  });

  Map<String, dynamic> toJson() => {
        'answer': answer,
        'confidence': confidence,
        'actions': actions,
        'warnings': warnings,
        'citations': citations.map((c) => c.toJson()).toList(),
        'evidenceAvailable': evidenceAvailable,
        'disagreements': disagreements,
        'followUpQuestions': followUpQuestions,
        if (language != null) 'language': language,
        if (uncertaintyFlags != null) 'uncertaintyFlags': uncertaintyFlags,
        if (conversationId != null) 'conversationId': conversationId,
        if (reusedMemories != null) 'reusedMemories': reusedMemories,
      };

  factory AstroBabaResponse.fromJson(Map<String, dynamic> json) =>
      AstroBabaResponse(
        answer: json['answer'] as String? ?? '',
        confidence: json['confidence'] as String? ?? 'High',
        actions: (json['actions'] as List<dynamic>?)
                ?.map((e) => e.toString())
                .toList() ??
            [],
        warnings: (json['warnings'] as List<dynamic>?)
                ?.map((e) => e.toString())
                .toList() ??
            [],
        citations: (json['citations'] as List<dynamic>?)
                ?.map((e) => BookCitation.fromJson(e as Map<String, dynamic>))
                .toList() ??
            [],
        evidenceAvailable: json['evidenceAvailable'] as bool? ?? true,
        disagreements: (json['disagreements'] as List<dynamic>?)
                ?.map((e) => e.toString())
                .toList() ??
            [],
        followUpQuestions: (json['followUpQuestions'] as List<dynamic>?)
                ?.map((e) => e.toString())
                .toList() ??
            [],
        language: json['language'] as String?,
        uncertaintyFlags: json['uncertaintyFlags'] as Map<String, dynamic>?,
        conversationId: json['conversationId'] as String?,
        reusedMemories: (json['reusedMemories'] as List<dynamic>?)
            ?.map((e) => e as Map<String, dynamic>)
            .toList(),
      );
}

class AstroMemoryModel {
  final String id;
  final String key;
  final String value;
  final String category;
  final bool userApproved;
  final DateTime createdAt;

  AstroMemoryModel({
    required this.id,
    required this.key,
    required this.value,
    required this.category,
    required this.userApproved,
    required this.createdAt,
  });

  factory AstroMemoryModel.fromJson(Map<String, dynamic> json) =>
      AstroMemoryModel(
        id: json['id'] as String? ?? '',
        key: json['key'] as String? ?? '',
        value: json['value'] as String? ?? '',
        category: json['category'] as String? ?? 'life_context',
        userApproved: json['userApproved'] as bool? ?? true,
        createdAt: json['createdAt'] != null
            ? DateTime.tryParse(json['createdAt'].toString()) ?? DateTime.now()
            : DateTime.now(),
      );
}

class AstroConversationModel {
  final String id;
  final String title;
  final int messageCount;
  final String? summary;
  final DateTime updatedAt;

  AstroConversationModel({
    required this.id,
    required this.title,
    required this.messageCount,
    this.summary,
    required this.updatedAt,
  });

  factory AstroConversationModel.fromJson(Map<String, dynamic> json) =>
      AstroConversationModel(
        id: json['id'] as String? ?? '',
        title: json['title'] as String? ?? 'Astrology Guidance',
        messageCount: (json['messageCount'] as num?)?.toInt() ?? 0,
        summary: json['summary'] as String?,
        updatedAt: json['updatedAt'] != null
            ? DateTime.tryParse(json['updatedAt'].toString()) ?? DateTime.now()
            : DateTime.now(),
      );
}

class ChatMessage {
  final String text;
  final bool isUser;
  final AstroBabaResponse? aiData;
  /// True when the message is an error that the user can retry.
  final bool isError;
  /// The original user query that triggered this error (used for retry).
  final String? retryQuery;

  ChatMessage({
    required this.text,
    required this.isUser,
    this.aiData,
    this.isError = false,
    this.retryQuery,
  });

  Map<String, dynamic> toJson() => {
        'text': text,
        'isUser': isUser,
        'isError': isError,
        if (retryQuery != null) 'retryQuery': retryQuery,
        if (aiData != null) 'aiData': aiData!.toJson(),
      };

  factory ChatMessage.fromJson(Map<String, dynamic> json) => ChatMessage(
        text: json['text'] as String? ?? '',
        isUser: json['isUser'] as bool? ?? false,
        isError: json['isError'] as bool? ?? false,
        retryQuery: json['retryQuery'] as String?,
        aiData: json['aiData'] != null
            ? AstroBabaResponse.fromJson(
                json['aiData'] as Map<String, dynamic>)
            : null,
      );
}
