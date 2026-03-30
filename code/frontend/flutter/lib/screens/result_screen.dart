import 'dart:async';
import 'dart:convert';
import 'dart:io';
import 'package:flutter/material.dart';
import 'package:flutter/services.dart' show rootBundle;
import 'package:http/http.dart' as http;
import 'package:shared_preferences/shared_preferences.dart';

class ResultScreen extends StatefulWidget {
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
  State<ResultScreen> createState() => _ResultScreenState();
}

class _ResultScreenState extends State<ResultScreen> {
  final String apiBase = "http://localhost:4000";
  String status = "Initializing...";
  String? resultUrl;
  String? errorMsg;
  String? jobId;

  @override
  void initState() {
    super.initState();
    _startTryOnJob();
  }

  Future<File> _getAssetAsFile(String assetPath) async {
    // A quick hack to turn a bundled asset into a File for uploading
    final byteData = await rootBundle.load(assetPath);
    // Usually need path_provider here, but we can try to write to a basic temp dir
    final tempDir = Directory.systemTemp;
    final tempFile = File('${tempDir.path}/${assetPath.split('/').last}');
    await tempFile.writeAsBytes(byteData.buffer.asUint8List(byteData.offsetInBytes, byteData.lengthInBytes));
    return tempFile;
  }

  Future<void> _startTryOnJob() async {
    try {
      setState(() => status = "Uploading images...");

      final prefs = await SharedPreferences.getInstance();
      final token = prefs.getString('accessToken');
      if (token == null) {
        throw Exception("You are not logged in.");
      }

      File targetCloth;
      if (widget.clothFile != null) {
        targetCloth = widget.clothFile!;
      } else {
        targetCloth = await _getAssetAsFile(widget.clothAsset!);
      }

      var request = http.MultipartRequest('POST', Uri.parse('$apiBase/api/tryon/jobs'));
      request.headers['Authorization'] = 'Bearer $token';

      request.files.add(await http.MultipartFile.fromPath('personImage', widget.user.path));
      request.files.add(await http.MultipartFile.fromPath('clothImage', targetCloth.path));

      var response = await request.send();
      var responseBody = await response.stream.bytesToString();
      var data = jsonDecode(responseBody);

      if (response.statusCode >= 400) {
        throw Exception(data['message'] ?? data['error'] ?? "Upload failed");
      }

      jobId = data['jobId'];
      _pollResult(token);

    } catch (e) {
      if (!mounted) return;
      setState(() {
        status = "Error";
        errorMsg = e.toString().replaceAll("Exception: ", "");
      });
    }
  }

  Future<void> _pollResult(String token) async {
    if (jobId == null) return;
    int attempts = 0;

    while (attempts < 40 && mounted) {
      setState(() => status = "Processing... (Attempt $attempts)");

      try {
        final res = await http.get(
          Uri.parse('$apiBase/api/tryon/jobs/$jobId'),
          headers: {'Authorization': 'Bearer $token'},
        );

        final data = jsonDecode(res.body);
        if (res.statusCode >= 400) {
          throw Exception(data['message'] ?? "Polling failed");
        }

        final jobStatus = data['status'];
        if (jobStatus == 'COMPLETED' || jobStatus == 'completed') {
          setState(() {
            status = "Completed!";
            resultUrl = "$apiBase${data['resultUrl']}";
          });
          return;
        } else if (jobStatus == 'FAILED' || jobStatus == 'failed') {
          throw Exception(data['errorMessage'] ?? "Job failed on server");
        }

      } catch (e) {
        setState(() {
          status = "Error";
          errorMsg = e.toString().replaceAll("Exception: ", "");
        });
        return;
      }

      attempts++;
      await Future.delayed(const Duration(seconds: 2));
    }

    if (mounted && resultUrl == null && errorMsg == null) {
      setState(() {
        status = "Timeout";
        errorMsg = "Taking too long. Server might be down.";
      });
    }
  }

  @override
  Widget build(BuildContext context) {
    return Scaffold(
      appBar: AppBar(title: const Text("Your Try-On Result")),
      body: Center(
        child: SingleChildScrollView(
          padding: const EdgeInsets.all(20),
          child: Column(
            mainAxisAlignment: MainAxisAlignment.center,
            children: [
              if (resultUrl != null)
                Column(
                  children: [
                    const Text("Looking good!", style: TextStyle(fontSize: 24, fontWeight: FontWeight.bold)),
                    const SizedBox(height: 20),
                    ClipRRect(
                      borderRadius: BorderRadius.circular(16),
                      child: Image.network(resultUrl!, height: 400, fit: BoxFit.cover),
                    ),
                  ],
                )
              else if (errorMsg != null)
                Column(
                  children: [
                    const Icon(Icons.error_outline, color: Colors.red, size: 60),
                    const SizedBox(height: 10),
                    Text(errorMsg!, style: const TextStyle(color: Colors.red, fontSize: 16), textAlign: TextAlign.center),
                  ],
                )
              else
                Column(
                  children: [
                    const CircularProgressIndicator(),
                    const SizedBox(height: 20),
                    Text(status, style: const TextStyle(fontSize: 16)),
                  ],
                ),
            ],
          ),
        ),
      ),
    );
  }
}
