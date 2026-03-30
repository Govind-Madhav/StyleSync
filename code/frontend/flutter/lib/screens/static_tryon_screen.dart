import 'dart:io';
import 'package:flutter/material.dart';
import 'package:image_picker/image_picker.dart';
import 'package:flutter_animate/flutter_animate.dart';
import '../theme/app_theme.dart';
import 'result_screen.dart';

class StaticTryOnScreen extends StatefulWidget {
  const StaticTryOnScreen({super.key});

  @override
  State<StaticTryOnScreen> createState() => _StaticTryOnScreenState();
}

class _StaticTryOnScreenState extends State<StaticTryOnScreen> {
  File? userImage;
  File? clothImage; // custom cloth (gallery/camera)
  String? catalogCloth; // selected from assets

  final ImagePicker picker = ImagePicker();

  final List<String> clothes = [
    "assets/clothes/dress1.png",
    "assets/clothes/dress2.png",
    "assets/clothes/dress3.png",
    "assets/clothes/dress4.png",
  ];

  Future pickUserFromGallery() async {
    final XFile? picked = await picker.pickImage(source: ImageSource.gallery);
    if (picked != null) setState(() => userImage = File(picked.path));
  }

  Future pickUserFromCamera() async {
    final XFile? picked = await picker.pickImage(source: ImageSource.camera);
    if (picked != null) setState(() => userImage = File(picked.path));
  }

  Future pickClothFromGallery() async {
    final XFile? picked = await picker.pickImage(source: ImageSource.gallery);
    if (picked != null) {
      setState(() {
        clothImage = File(picked.path);
        catalogCloth = null;
      });
    }
  }

  Future pickClothFromCamera() async {
    final XFile? picked = await picker.pickImage(source: ImageSource.camera);
    if (picked != null) {
      setState(() {
        clothImage = File(picked.path);
        catalogCloth = null;
      });
    }
  }

  bool get isReady => userImage != null && (clothImage != null || catalogCloth != null);

  Widget _buildUploadBox({
    required String title,
    required IconData icon,
    required bool hasImage,
    required Widget imagePreview,
    required VoidCallback onGallery,
    required VoidCallback onCamera,
  }) {
    return GlassCard(
      padding: const EdgeInsets.all(16),
      child: Column(
        crossAxisAlignment: CrossAxisAlignment.start,
        children: [
          Row(
            children: [
              Icon(icon, color: AppTheme.brand400, size: 20),
              const SizedBox(width: 8),
              Text(title, style: const TextStyle(fontSize: 16, fontWeight: FontWeight.bold, color: Colors.white)),
            ],
          ),
          const SizedBox(height: 16),
          Container(
            height: 200,
            width: double.infinity,
            decoration: BoxDecoration(
              color: Colors.white.withOpacity(0.05),
              borderRadius: BorderRadius.circular(16),
              border: Border.all(color: hasImage ? AppTheme.brand500 : Colors.white.withOpacity(0.1), width: 2),
            ),
            child: hasImage 
              ? ClipRRect(
                  borderRadius: BorderRadius.circular(14),
                  child: imagePreview,
                )
              : Column(
                  mainAxisAlignment: MainAxisAlignment.center,
                  children: [
                    Icon(Icons.add_photo_alternate_outlined, size: 48, color: Colors.white.withOpacity(0.3)),
                    const SizedBox(height: 12),
                    Text("Select an image", style: TextStyle(color: Colors.white.withOpacity(0.4))),
                  ],
                ),
          ),
          const SizedBox(height: 16),
          Row(
            children: [
              Expanded(
                child: OutlinedButton.icon(
                  icon: const Icon(Icons.photo_library, size: 18),
                  label: const Text("Gallery", style: TextStyle(fontSize: 13)),
                  style: OutlinedButton.styleFrom(
                    foregroundColor: Colors.white,
                    side: BorderSide(color: Colors.white.withOpacity(0.2)),
                    shape: RoundedRectangleBorder(borderRadius: BorderRadius.circular(12)),
                  ),
                  onPressed: onGallery,
                ),
              ),
              const SizedBox(width: 12),
              Expanded(
                child: OutlinedButton.icon(
                  icon: const Icon(Icons.camera_alt, size: 18),
                  label: const Text("Camera", style: TextStyle(fontSize: 13)),
                  style: OutlinedButton.styleFrom(
                    foregroundColor: Colors.white,
                    side: BorderSide(color: Colors.white.withOpacity(0.2)),
                    shape: RoundedRectangleBorder(borderRadius: BorderRadius.circular(12)),
                  ),
                  onPressed: onCamera,
                ),
              ),
            ],
          ),
        ],
      ),
    );
  }

  @override
  Widget build(BuildContext context) {
    return Scaffold(
      appBar: AppBar(
        title: const Text("Static Try-On"),
        backgroundColor: Colors.transparent,
        elevation: 0,
      ),
      extendBodyBehindAppBar: true,
      body: Container(
        decoration: AppTheme.cosmicBackground,
        child: SafeArea(
          child: SingleChildScrollView(
            padding: const EdgeInsets.all(24),
            child: Column(
              crossAxisAlignment: CrossAxisAlignment.start,
              children: [
                const Text(
                  "Create Your Look",
                  style: TextStyle(fontSize: 32, fontWeight: FontWeight.w900, color: Colors.white),
                ).animate().slideX(begin: -0.2).fadeIn(),
                Text(
                  "Upload a photo of yourself and a garment.",
                  style: TextStyle(fontSize: 14, color: Colors.white.withOpacity(0.6)),
                ).animate().slideX(begin: -0.2, delay: 100.ms).fadeIn(delay: 100.ms),
                const SizedBox(height: 32),

                // USER IMAGE BOX
                _buildUploadBox(
                  title: "1. Your Photo",
                  icon: Icons.person,
                  hasImage: userImage != null,
                  imagePreview: userImage == null ? const SizedBox() : Image.file(userImage!, fit: BoxFit.cover),
                  onGallery: pickUserFromGallery,
                  onCamera: pickUserFromCamera,
                ).animate().fadeIn(delay: 200.ms).slideY(begin: 0.1),

                const SizedBox(height: 32),
                
                // OR DIVIDER
                Row(
                  children: [
                    Expanded(child: Divider(color: Colors.white.withOpacity(0.2))),
                    const Padding(
                      padding: EdgeInsets.symmetric(horizontal: 16),
                      child: Text("2. Choose Garment", style: TextStyle(color: Colors.white70, fontWeight: FontWeight.bold)),
                    ),
                    Expanded(child: Divider(color: Colors.white.withOpacity(0.2))),
                  ],
                ).animate().fadeIn(delay: 300.ms),
                
                const SizedBox(height: 24),

                // CATALOG GRID
                GridView.builder(
                  shrinkWrap: true,
                  physics: const NeverScrollableScrollPhysics(),
                  itemCount: clothes.length,
                  gridDelegate: const SliverGridDelegateWithFixedCrossAxisCount(
                    crossAxisCount: 2,
                    crossAxisSpacing: 16,
                    mainAxisSpacing: 16,
                    childAspectRatio: 0.8,
                  ),
                  itemBuilder: (context, index) {
                    final cloth = clothes[index];
                    final isSelected = cloth == catalogCloth;
                    return GestureDetector(
                      onTap: () {
                        setState(() {
                          catalogCloth = cloth;
                          clothImage = null;
                        });
                      },
                      child: Container(
                        decoration: BoxDecoration(
                          borderRadius: BorderRadius.circular(16),
                          border: Border.all(
                            color: isSelected ? AppTheme.brand400 : Colors.white.withOpacity(0.1),
                            width: isSelected ? 3 : 1,
                          ),
                          boxShadow: isSelected ? [BoxShadow(color: AppTheme.brand500.withOpacity(0.4), blurRadius: 15)] : [],
                        ),
                        child: ClipRRect(
                          borderRadius: BorderRadius.circular(14),
                          child: Stack(
                            fit: StackFit.expand,
                            children: [
                              Image.asset(cloth, fit: BoxFit.cover),
                              if (isSelected)
                                Container(
                                  color: Colors.black.withOpacity(0.3),
                                  child: const Center(
                                    child: Icon(Icons.check_circle, color: AppTheme.brand400, size: 40),
                                  ),
                                ),
                            ],
                          ),
                        ),
                      ),
                    );
                  },
                ).animate().fadeIn(delay: 400.ms),

                const SizedBox(height: 24),
                
                // CUSTOM CLOTH BOX
                _buildUploadBox(
                  title: "Or Upload Custom Garment",
                  icon: Icons.dry_cleaning,
                  hasImage: clothImage != null,
                  imagePreview: clothImage == null ? const SizedBox() : Image.file(clothImage!, fit: BoxFit.cover),
                  onGallery: pickClothFromGallery,
                  onCamera: pickClothFromCamera,
                ).animate().fadeIn(delay: 500.ms).slideY(begin: 0.1),

                const SizedBox(height: 40),

                BrandGlowButton(
                  text: "Generate Try-On",
                  icon: const Icon(Icons.auto_awesome, color: Colors.white),
                  onPressed: isReady
                      ? () {
                          Navigator.push(
                            context,
                            MaterialPageRoute(
                              builder: (_) => ResultScreen(
                                user: userImage!,
                                clothFile: clothImage,
                                clothAsset: catalogCloth,
                              ),
                            ),
                          );
                        }
                      : null,
                ).animate().fadeIn(delay: 600.ms),
                
                const SizedBox(height: 40),
              ],
            ),
          ),
        ),
      ),
    );
  }
}
