import 'dart:io';
import 'package:flutter/material.dart';

class ResultScreen extends StatelessWidget {
  final File user;
  final File? clothFile;
  final String? clothAsset;

  const ResultScreen({
    super.key,
    required this.user,
    this.clothFile,
    this.clothAsset,
  });

  @override
  Widget build(BuildContext context) {
    Widget clothWidget = clothFile != null
        ? Image.file(clothFile!, height: 250)
        : Image.asset(clothAsset!, height: 250);

    return Scaffold(
      appBar: AppBar(title: const Text("Result")),
      body: Center(
        child: Column(
          mainAxisAlignment: MainAxisAlignment.center,
          children: [
            const Text("Dummy Result (AI will go here)"),
            const SizedBox(height: 20),
            Image.file(user, height: 250),
            const Text("+"),
            clothWidget,
          ],
        ),
      ),
    );
  }
}
