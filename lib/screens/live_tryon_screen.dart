import 'package:flutter/material.dart';

class LiveTryOnScreen extends StatelessWidget {
  const LiveTryOnScreen({super.key});

  @override
  Widget build(BuildContext context) {
    return Scaffold(
      appBar: AppBar(title: Text("Live Try-On")),
      body: Center(child: Text("Camera preview here")),
    );
  }
}
