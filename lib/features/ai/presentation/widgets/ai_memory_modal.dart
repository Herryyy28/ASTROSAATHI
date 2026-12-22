import 'package:flutter/material.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:shared_preferences/shared_preferences.dart';
import 'dart:convert';

import '../../../../core/providers/locale_provider.dart';
import '../../../../core/providers/profile_provider.dart';
import '../../../../core/providers/repository_providers.dart';
import '../../../../core/engine/models/ai_data.dart';
import '../../../../core/theme/app_colors.dart';
import '../../../../core/widgets/astro_components.dart';
import '../../../auth/data/auth_repository.dart';
import '../providers/astro_baba_provider.dart';

class AiMemoryModal extends ConsumerStatefulWidget {
  const AiMemoryModal({super.key});

  static Future<void> show(BuildContext context) {
    return showModalBottomSheet(
      context: context,
      isScrollControlled: true,
      backgroundColor: Colors.transparent,
      barrierColor: AppColors.textPrimaryLight.withValues(alpha: 0.32),
      builder: (context) => const AiMemoryModal(),
    );
  }

  @override
  ConsumerState<AiMemoryModal> createState() => _AiMemoryModalState();
}

class _AiMemoryModalState extends ConsumerState<AiMemoryModal>
    with SingleTickerProviderStateMixin {
  static const String _memoriesStorageKey =
      'astrobaba_user_approved_memories_v1';

  late final TabController _tabController;
  List<Map<String, String>> _memories = [];
  List<AstroConversationModel> _conversations = [];
  bool _isLoading = true;
  String? _backendError;

  @override
  void initState() {
    super.initState();
    _tabController = TabController(length: 2, vsync: this);
    _loadAllData();
  }

  @override
  void dispose() {
    _tabController.dispose();
    super.dispose();
  }

  Future<void> _loadAllData() async {
    setState(() {
      _isLoading = true;
      _backendError = null;
    });

    final apiClient = ref.read(astroApiClientProvider);
    final session = ref.read(userSessionProvider);

    // 1. Load memories from backend API first, with fallback to local SharedPreferences
    try {
      final memResult = await apiClient.getMemories(authToken: session.token);
      memResult.when(
        success: (apiMemories) {
          if (apiMemories.isNotEmpty) {
            _memories = apiMemories
                .map((m) => {
                      'id': m.id,
                      'key': m.key,
                      'value': m.value,
                      'category': m.category,
                    })
                .toList();
          } else {
            _loadLocalMemoriesFallback();
          }
        },
        failure: (_) {
          _loadLocalMemoriesFallback();
        },
      );
    } catch (_) {
      _loadLocalMemoriesFallback();
    }

    // 2. Load past conversations from backend API
    try {
      final convResult =
          await apiClient.getConversations(authToken: session.token);
      convResult.when(
        success: (convs) {
          _conversations = convs;
        },
        failure: (e) {
          _backendError = e.message;
        },
      );
    } catch (_) {}

    if (mounted) {
      setState(() => _isLoading = false);
    }
  }

  Future<void> _loadLocalMemoriesFallback() async {
    try {
      final prefs = await SharedPreferences.getInstance();
      final raw = prefs.getString(_memoriesStorageKey);
      if (raw != null && raw.isNotEmpty) {
        final decoded = jsonDecode(raw) as List<dynamic>;
        _memories = decoded
            .map((e) => Map<String, String>.from(e as Map))
            .toList();
      } else {
        final lang = ref.read(localeProvider);
        _memories = [
          {
            'id': 'mem-lang-1',
            'key': 'preferred_language',
            'value': lang.code.toUpperCase(),
            'category': 'Preferences',
          },
          {
            'id': 'mem-depth-1',
            'key': 'explanation_depth',
            'value': 'Detailed Vedic reasoning with classical citations',
            'category': 'Preferences',
          },
        ];
        await _saveLocalMemories();
      }
    } catch (_) {
      _memories = [];
    }
  }

  Future<void> _saveLocalMemories() async {
    try {
      final prefs = await SharedPreferences.getInstance();
      await prefs.setString(_memoriesStorageKey, jsonEncode(_memories));
    } catch (_) {}
  }

  Future<void> _deleteMemory(int index) async {
    final mem = _memories[index];
    final memId = mem['id'];

    setState(() {
      _memories.removeAt(index);
    });
    await _saveLocalMemories();

    if (memId != null && !memId.startsWith('mem-lang') && !memId.startsWith('mem-depth')) {
      final apiClient = ref.read(astroApiClientProvider);
      final session = ref.read(userSessionProvider);
      await apiClient.deleteMemory(memId, authToken: session.token);
    }

    if (mounted) {
      ScaffoldMessenger.of(context).showSnackBar(
        const SnackBar(
          content: Text('Memory deleted. It will be excluded from future AI context.'),
          duration: Duration(seconds: 2),
        ),
      );
    }
  }

  Future<void> _clearAllMemories() async {
    final confirmed = await showDialog<bool>(
      context: context,
      builder: (ctx) => AlertDialog(
        title: const Text('Reset All Long-Term Memory?'),
        content: const Text(
          'This will permanently delete all saved preferences, context, and guidance preferences. Astro Baba will not recall past customized facts.',
        ),
        actions: [
          TextButton(
            onPressed: () => Navigator.pop(ctx, false),
            child: const Text('Cancel'),
          ),
          FilledButton(
            style: FilledButton.styleFrom(backgroundColor: Colors.redAccent),
            onPressed: () => Navigator.pop(ctx, true),
            child: const Text('Delete All'),
          ),
        ],
      ),
    );

    if (confirmed == true) {
      setState(() => _memories = []);
      final prefs = await SharedPreferences.getInstance();
      await prefs.remove(_memoriesStorageKey);

      final apiClient = ref.read(astroApiClientProvider);
      final session = ref.read(userSessionProvider);
      await apiClient.clearAllMemories(authToken: session.token);

      if (mounted) {
        ScaffoldMessenger.of(context).showSnackBar(
          const SnackBar(
            content: Text('All AI memories cleared (Right to be Forgotten).'),
            duration: Duration(seconds: 2),
          ),
        );
      }
    }
  }

  void _showAddMemoryDialog() {
    final keyCtrl = TextEditingController();
    final valCtrl = TextEditingController();

    showDialog(
      context: context,
      builder: (ctx) => AlertDialog(
        title: const Text('Add User-Approved Memory'),
        content: SingleChildScrollView(
          child: Column(
            mainAxisSize: MainAxisSize.min,
            crossAxisAlignment: CrossAxisAlignment.start,
            children: [
              const Text(
                'Astro Baba only saves context with your explicit consent.',
                style: TextStyle(fontSize: 12, color: AppColors.secondary),
              ),
              const SizedBox(height: 12),
              TextField(
                controller: keyCtrl,
                decoration: const InputDecoration(
                  labelText: 'Memory Key (e.g. career_goal, focus_area)',
                  border: OutlineInputBorder(),
                  isDense: true,
                ),
              ),
              const SizedBox(height: 12),
              TextField(
                controller: valCtrl,
                decoration: const InputDecoration(
                  labelText: 'Value (e.g. Civil Services preparation)',
                  border: OutlineInputBorder(),
                  isDense: true,
                ),
              ),
            ],
          ),
        ),
        actions: [
          TextButton(
            onPressed: () => Navigator.pop(ctx),
            child: const Text('Cancel'),
          ),
          FilledButton(
            onPressed: () async {
              final k = keyCtrl.text.trim();
              final v = valCtrl.text.trim();
              if (k.isNotEmpty && v.isNotEmpty) {
                final apiClient = ref.read(astroApiClientProvider);
                final session = ref.read(userSessionProvider);
                final res = await apiClient.saveMemory(
                  key: k,
                  value: v,
                  authToken: session.token,
                );

                String newId = 'mem-${DateTime.now().millisecondsSinceEpoch}';
                res.when(
                  success: (saved) => newId = saved.id,
                  failure: (_) {},
                );

                setState(() {
                  _memories.add({
                    'id': newId,
                    'key': k,
                    'value': v,
                    'category': 'User Consent Context',
                  });
                });
                await _saveLocalMemories();
                if (ctx.mounted) Navigator.pop(ctx);
              }
            },
            child: const Text('Save Memory'),
          ),
        ],
      ),
    );
  }

  Future<void> _selectConversation(String conversationId) async {
    final success = await ref
        .read(astroBabaProvider.notifier)
        .loadConversation(conversationId);

    if (mounted) {
      Navigator.pop(context);
      if (success) {
        ScaffoldMessenger.of(context).showSnackBar(
          const SnackBar(
            content: Text('Conversation restored. Continuing thread...'),
            duration: Duration(seconds: 2),
          ),
        );
      }
    }
  }

  @override
  Widget build(BuildContext context) {
    final profile = ref.watch(activeProfileProvider);

    return Container(
      height: MediaQuery.of(context).size.height * 0.8,
      decoration: const BoxDecoration(
        color: AppColors.backgroundLight,
        borderRadius: BorderRadius.vertical(top: Radius.circular(24)),
      ),
      padding: EdgeInsets.fromLTRB(
        20,
        14,
        20,
        MediaQuery.of(context).viewInsets.bottom + 16,
      ),
      child: Column(
        crossAxisAlignment: CrossAxisAlignment.start,
        children: [
          // Drag handle
          Center(
            child: Container(
              width: 38,
              height: 4,
              decoration: BoxDecoration(
                color: AppColors.borderLight,
                borderRadius: BorderRadius.circular(2),
              ),
            ),
          ),
          const SizedBox(height: 14),

          // Header
          Row(
            children: [
              Container(
                padding: const EdgeInsets.all(8),
                decoration: BoxDecoration(
                  color: AppColors.softLavender,
                  borderRadius: BorderRadius.circular(10),
                ),
                child: const Icon(
                  Icons.psychology_alt_rounded,
                  color: AppColors.primaryLightMode,
                  size: 22,
                ),
              ),
              const SizedBox(width: 12),
              const Expanded(
                child: Column(
                  crossAxisAlignment: CrossAxisAlignment.start,
                  children: [
                    Text(
                      'AI Memory & Conversations',
                      style: TextStyle(
                        fontSize: 17,
                        fontWeight: FontWeight.w700,
                        color: AppColors.textPrimaryLight,
                      ),
                    ),
                    Text(
                      'Long-term context, history and privacy controls',
                      style: TextStyle(
                        fontSize: 12,
                        color: AppColors.secondary,
                      ),
                    ),
                  ],
                ),
              ),
              IconButton(
                icon: const Icon(Icons.close_rounded),
                onPressed: () => Navigator.pop(context),
              ),
            ],
          ),
          const SizedBox(height: 12),

          // Tab Bar
          TabBar(
            controller: _tabController,
            labelColor: AppColors.primaryLightMode,
            unselectedLabelColor: AppColors.secondary,
            indicatorColor: AppColors.primaryLightMode,
            indicatorWeight: 3,
            tabs: const [
              Tab(text: 'Approved Memory'),
              Tab(text: 'Past Conversations'),
            ],
          ),
          const SizedBox(height: 12),

          Expanded(
            child: TabBarView(
              controller: _tabController,
              children: [
                // TAB 1: Approved Memory
                _buildMemoryTab(profile),

                // TAB 2: Past Conversations
                _buildConversationsTab(),
              ],
            ),
          ),
        ],
      ),
    );
  }

  Widget _buildMemoryTab(dynamic profile) {
    return ListView(
      children: [
        // Verified Chart Banner
        AstroCard(
          padding: const EdgeInsets.all(12),
          child: Row(
            children: [
              const Icon(
                Icons.verified_rounded,
                color: Color(0xFF1E7E34),
                size: 20,
              ),
              const SizedBox(width: 10),
              Expanded(
                child: Column(
                  crossAxisAlignment: CrossAxisAlignment.start,
                  children: [
                    Text(
                      'Reusing Birth Profile: ${profile.name.isNotEmpty ? profile.name : "Active Seeker"}',
                      style: const TextStyle(
                        fontSize: 12.5,
                        fontWeight: FontWeight.w600,
                        color: AppColors.textPrimaryLight,
                      ),
                    ),
                    Text(
                      profile.dob.isNotEmpty
                          ? 'DOB: ${profile.dob} • ${profile.birthPlace}'
                          : 'Birth coordinates automatically reused for AI answers',
                      style: const TextStyle(
                        fontSize: 11,
                        color: AppColors.secondary,
                      ),
                    ),
                  ],
                ),
              ),
            ],
          ),
        ),
        const SizedBox(height: 14),

        // Action Header
        Row(
          mainAxisAlignment: MainAxisAlignment.spaceBetween,
          children: [
            const Text(
              'SAVED AI PREFERENCES',
              style: TextStyle(
                fontSize: 11.5,
                fontWeight: FontWeight.w700,
                letterSpacing: 0.6,
                color: AppColors.secondary,
              ),
            ),
            TextButton.icon(
              icon: const Icon(Icons.add, size: 16),
              label: const Text('Add Memory', style: TextStyle(fontSize: 12)),
              onPressed: _showAddMemoryDialog,
            ),
          ],
        ),
        const SizedBox(height: 4),

        if (_isLoading)
          const Center(
            child: Padding(
              padding: EdgeInsets.all(24.0),
              child: CircularProgressIndicator(),
            ),
          )
        else if (_memories.isEmpty)
          AstroCard(
            padding: const EdgeInsets.symmetric(horizontal: 16, vertical: 14),
            child: const Row(
              children: [
                Icon(Icons.info_outline, size: 18, color: AppColors.secondary),
                SizedBox(width: 10),
                Expanded(
                  child: Text(
                    'No long-term memories saved. Sensitive chat data is never converted to memory without consent.',
                    style: TextStyle(fontSize: 12, color: AppColors.secondary),
                  ),
                ),
              ],
            ),
          )
        else
          ..._memories.asMap().entries.map((entry) {
            final idx = entry.key;
            final mem = entry.value;
            return Padding(
              padding: const EdgeInsets.only(bottom: 8),
              child: AstroCard(
                padding: const EdgeInsets.symmetric(
                  horizontal: 14,
                  vertical: 10,
                ),
                child: Row(
                  children: [
                    const Icon(
                      Icons.bookmark_outline_rounded,
                      size: 18,
                      color: AppColors.primaryLightMode,
                    ),
                    const SizedBox(width: 10),
                    Expanded(
                      child: Column(
                        crossAxisAlignment: CrossAxisAlignment.start,
                        children: [
                          Text(
                            mem['key'] ?? '',
                            style: const TextStyle(
                              fontSize: 12,
                              fontWeight: FontWeight.w600,
                              color: AppColors.textPrimaryLight,
                            ),
                          ),
                          Text(
                            mem['value'] ?? '',
                            style: const TextStyle(
                              fontSize: 11.5,
                              color: AppColors.secondary,
                            ),
                          ),
                        ],
                      ),
                    ),
                    IconButton(
                      icon: const Icon(
                        Icons.delete_outline_rounded,
                        size: 18,
                        color: Colors.redAccent,
                      ),
                      onPressed: () => _deleteMemory(idx),
                      tooltip: 'Delete memory',
                    ),
                  ],
                ),
              ),
            );
          }),

        const SizedBox(height: 16),

        // Action Buttons
        Row(
          children: [
            Expanded(
              child: OutlinedButton.icon(
                icon: const Icon(Icons.history_rounded, size: 18),
                label: const Text('Clear Active Chat'),
                onPressed: () async {
                  await ref.read(astroBabaProvider.notifier).clearHistory();
                  if (mounted) {
                    Navigator.pop(context);
                    ScaffoldMessenger.of(context).showSnackBar(
                      const SnackBar(
                        content: Text('Active chat history cleared.'),
                        duration: Duration(seconds: 2),
                      ),
                    );
                  }
                },
              ),
            ),
            const SizedBox(width: 10),
            if (_memories.isNotEmpty)
              OutlinedButton.icon(
                style: OutlinedButton.styleFrom(
                  foregroundColor: Colors.redAccent,
                  side: const BorderSide(color: Colors.redAccent),
                ),
                icon: const Icon(Icons.delete_forever_rounded, size: 18),
                label: const Text('Clear All'),
                onPressed: _clearAllMemories,
              ),
          ],
        ),
      ],
    );
  }

  Widget _buildConversationsTab() {
    if (_isLoading) {
      return const Center(child: CircularProgressIndicator());
    }

    if (_conversations.isEmpty) {
      return Center(
        child: Padding(
          padding: const EdgeInsets.all(24.0),
          child: Column(
            mainAxisSize: MainAxisSize.min,
            children: [
              const Icon(
                Icons.chat_bubble_outline_rounded,
                size: 36,
                color: AppColors.secondary,
              ),
              const SizedBox(height: 12),
              const Text(
                'No Previous Conversations',
                style: TextStyle(
                  fontSize: 14,
                  fontWeight: FontWeight.w600,
                  color: AppColors.textPrimaryLight,
                ),
              ),
              const SizedBox(height: 6),
              Text(
                _backendError ??
                    'When you chat with Astro Baba, threads are persisted safely in your private account.',
                textAlign: TextAlign.center,
                style: const TextStyle(
                  fontSize: 12,
                  color: AppColors.secondary,
                ),
              ),
            ],
          ),
        ),
      );
    }

    return ListView.builder(
      itemCount: _conversations.length,
      itemBuilder: (ctx, i) {
        final conv = _conversations[i];
        return Padding(
          padding: const EdgeInsets.only(bottom: 8.0),
          child: AstroCard(
            padding: const EdgeInsets.symmetric(horizontal: 14, vertical: 12),
            onTap: () => _selectConversation(conv.id),
            child: Row(
              children: [
                Container(
                  padding: const EdgeInsets.all(8),
                  decoration: BoxDecoration(
                    color: AppColors.softLavender,
                    borderRadius: BorderRadius.circular(8),
                  ),
                  child: const Icon(
                    Icons.forum_outlined,
                    size: 18,
                    color: AppColors.primaryLightMode,
                  ),
                ),
                const SizedBox(width: 12),
                Expanded(
                  child: Column(
                    crossAxisAlignment: CrossAxisAlignment.start,
                    children: [
                      Text(
                        conv.title,
                        style: const TextStyle(
                          fontSize: 13,
                          fontWeight: FontWeight.w600,
                          color: AppColors.textPrimaryLight,
                        ),
                        maxLines: 1,
                        overflow: TextOverflow.ellipsis,
                      ),
                      const SizedBox(height: 3),
                      Text(
                        '${conv.messageCount} messages • ${conv.updatedAt.toLocal().toString().split(' ')[0]}',
                        style: const TextStyle(
                          fontSize: 11,
                          color: AppColors.secondary,
                        ),
                      ),
                      if (conv.summary != null && conv.summary!.isNotEmpty) ...[
                        const SizedBox(height: 4),
                        Text(
                          conv.summary!,
                          style: const TextStyle(
                            fontSize: 10.5,
                            fontStyle: FontStyle.italic,
                            color: AppColors.secondary,
                          ),
                          maxLines: 1,
                          overflow: TextOverflow.ellipsis,
                        ),
                      ],
                    ],
                  ),
                ),
                const Icon(
                  Icons.arrow_forward_ios_rounded,
                  size: 14,
                  color: AppColors.secondary,
                ),
              ],
            ),
          ),
        );
      },
    );
  }
}
