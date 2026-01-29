import 'dart:io';
import 'package:flutter/material.dart';
import 'package:image_picker/image_picker.dart';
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

  // -------- User image --------
  Future pickUserFromGallery() async {
    final XFile? picked = await picker.pickImage(source: ImageSource.gallery);
    if (picked != null) setState(() => userImage = File(picked.path));
  }

  Future pickUserFromCamera() async {
    final XFile? picked = await picker.pickImage(source: ImageSource.camera);
    if (picked != null) setState(() => userImage = File(picked.path));
  }

  // -------- Cloth (custom) --------
  Future pickClothFromGallery() async {
    final XFile? picked = await picker.pickImage(source: ImageSource.gallery);
    if (picked != null) {
      setState(() {
        clothImage = File(picked.path);
        catalogCloth = null; // override catalog
      });
    }
  }

  Future pickClothFromCamera() async {
    final XFile? picked = await picker.pickImage(source: ImageSource.camera);
    if (picked != null) {
      setState(() {
        clothImage = File(picked.path);
        catalogCloth = null; // override catalog
      });
    }
  }

  bool get isReady =>
      userImage != null && (clothImage != null || catalogCloth != null);

  @override
  Widget build(BuildContext context) {
    return Scaffold(
      appBar: AppBar(title: const Text("Static Try-On")),
      body: SingleChildScrollView(
        padding: const EdgeInsets.all(20),
        child: Column(
          crossAxisAlignment: CrossAxisAlignment.start,
          children: [
            // USER SECTION
            const Text(
              "Your Photo",
              style: TextStyle(fontSize: 18, fontWeight: FontWeight.bold),
            ),
            const SizedBox(height: 10),
            Row(
              children: [
                Expanded(
                  child: OutlinedButton(
                    onPressed: pickUserFromGallery,
                    child: const Text("Gallery"),
                  ),
                ),
                const SizedBox(width: 10),
                Expanded(
                  child: OutlinedButton(
                    onPressed: pickUserFromCamera,
                    child: const Text("Camera"),
                  ),
                ),
              ],
            ),
            const SizedBox(height: 10),
            Container(
              height: 220,
              width: double.infinity,
              decoration: BoxDecoration(
                color: Colors.grey[200],
                borderRadius: BorderRadius.circular(16),
              ),
              child: userImage == null
                  ? const Center(child: Text("No user image selected"))
                  : ClipRRect(
                      borderRadius: BorderRadius.circular(16),
                      child: Image.file(userImage!, fit: BoxFit.cover),
                    ),
            ),

            const SizedBox(height: 30),

            // CLOTH SECTION
            const Text(
              "Choose a Dress",
              style: TextStyle(fontSize: 18, fontWeight: FontWeight.bold),
            ),
            const SizedBox(height: 10),

            // Catalog grid
            GridView.builder(
              shrinkWrap: true,
              physics: const NeverScrollableScrollPhysics(),
              itemCount: clothes.length,
              gridDelegate: const SliverGridDelegateWithFixedCrossAxisCount(
                crossAxisCount: 2,
                crossAxisSpacing: 10,
                mainAxisSpacing: 10,
              ),
              itemBuilder: (context, index) {
                final cloth = clothes[index];
                final isSelected = cloth == catalogCloth;
                return GestureDetector(
                  onTap: () {
                    setState(() {
                      catalogCloth = cloth;
                      clothImage = null; // override custom
                    });
                  },
                  child: Container(
                    decoration: BoxDecoration(
                      borderRadius: BorderRadius.circular(14),
                      border: Border.all(
                        color: isSelected ? Colors.purple : Colors.transparent,
                        width: 3,
                      ),
                    ),
                    child: ClipRRect(
                      borderRadius: BorderRadius.circular(14),
                      child: Image.asset(cloth, fit: BoxFit.cover),
                    ),
                  ),
                );
              },
            ),

            const SizedBox(height: 15),
            const Center(child: Text("OR")),
            const SizedBox(height: 15),

            // Custom cloth buttons
            Row(
              children: [
                Expanded(
                  child: OutlinedButton(
                    onPressed: pickClothFromGallery,
                    child: const Text("Upload Cloth"),
                  ),
                ),
                const SizedBox(width: 10),
                Expanded(
                  child: OutlinedButton(
                    onPressed: pickClothFromCamera,
                    child: const Text("Capture Cloth"),
                  ),
                ),
              ],
            ),
            const SizedBox(height: 10),

            // Custom cloth preview
            Container(
              height: 180,
              width: double.infinity,
              decoration: BoxDecoration(
                color: Colors.grey[100],
                borderRadius: BorderRadius.circular(16),
              ),
              child: clothImage == null
                  ? const Center(child: Text("No custom cloth selected"))
                  : ClipRRect(
                      borderRadius: BorderRadius.circular(16),
                      child: Image.file(clothImage!, fit: BoxFit.cover),
                    ),
            ),

            const SizedBox(height: 30),

            // TRY
            SizedBox(
              width: double.infinity,
              child: ElevatedButton(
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
                child: const Text("Try Now"),
              ),
            ),
          ],
        ),
      ),
    );
  }
}
