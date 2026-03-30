import 'dart:io';
import 'dart:convert';
import 'dart:async';
import 'dart:ui' as ui;
import 'package:flutter/material.dart';
import 'package:camera/camera.dart';
import 'package:flutter/services.dart';
import 'package:google_mlkit_pose_detection/google_mlkit_pose_detection.dart';
import 'package:image_picker/image_picker.dart';
import 'package:permission_handler/permission_handler.dart';
import 'package:flutter_animate/flutter_animate.dart';
import '../theme/app_theme.dart';

class LiveTryOnScreen extends StatefulWidget {
  const LiveTryOnScreen({super.key});

  @override
  State<LiveTryOnScreen> createState() => _LiveTryOnScreenState();
}

class _LiveTryOnScreenState extends State<LiveTryOnScreen> {
  CameraController? _cameraController;
  final PoseDetector _poseDetector = PoseDetector(options: PoseDetectorOptions(
    mode: PoseDetectionMode.stream,
    model: PoseDetectionModel.accurate,
  ));
  bool _isProcessingImage = false;
  Pose? _currentPose;
  ui.Image? _clothImage;
  String? _selectedClothKey;
  String _assetStatusMessage = "";
  bool _isInitializing = true;
  String? _initError;
  final ImagePicker _imagePicker = ImagePicker();
  static const String _assetPrefix = 'asset::';
  static const String _filePrefix = 'file::';

  List<String> _assetClothes = [];
  List<String> _localClothes = [];

  List<String> get _allClothKeys => [
        ..._localClothes.map((p) => '$_filePrefix$p'),
        ..._assetClothes.map((p) => '$_assetPrefix$p'),
      ];

  @override
  void initState() {
    super.initState();
    _initLiveTryOn();
  }

  Future<void> _initLiveTryOn() async {
    if (!mounted) return;
    setState(() {
      _isInitializing = true;
      _initError = null;
    });

    try {
      final status = await Permission.camera.request();
      if (status != PermissionStatus.granted) {
        setState(() => _initError = 'Camera permission is required for Live Try-On.');
        return;
      }

      await _loadAvailableClothes();
      if (_selectedClothKey != null) {
        await _loadClothByKey(_selectedClothKey!);
      }

      final cameras = await availableCameras().timeout(const Duration(seconds: 10));
      if (cameras.isEmpty) {
        setState(() => _initError = 'No camera found on this device.');
        return;
      }

      final frontCamera = cameras.firstWhere(
        (c) => c.lensDirection == CameraLensDirection.front,
        orElse: () => cameras.first,
      );

      _cameraController = CameraController(
        frontCamera,
        ResolutionPreset.medium,
        enableAudio: false,
        imageFormatGroup: Platform.isAndroid ? ImageFormatGroup.nv21 : ImageFormatGroup.bgra8888,
      );

      await _cameraController!.initialize();
      if (!mounted) return;

      _cameraController!.startImageStream((CameraImage image) {
        if (!_isProcessingImage) {
          _processCameraImage(image);
        }
      });
    } on PlatformException catch (e) {
      if (!mounted) return;
      setState(() => _initError = e.message ?? 'Camera access failed.');
    } catch (_) {
      if (!mounted) return;
      setState(() => _initError = 'Failed to initialize camera. Please try again.');
    } finally {
      if (mounted) setState(() => _isInitializing = false);
    }
  }

  Future<void> _loadAvailableClothes() async {
    try {
      final manifestJson = await rootBundle.loadString('AssetManifest.json');
      final dynamic manifestMap = jsonDecode(manifestJson);
      final discovered = <String>[];

      if (manifestMap is Map<String, dynamic>) {
        for (final key in manifestMap.keys) {
          if (key.startsWith('assets/clothes/')) discovered.add(key);
        }
      }

      discovered.sort();
      setState(() {
        _assetClothes = discovered;
        _selectedClothKey = discovered.isNotEmpty ? '$_assetPrefix${discovered.first}' : null;
      });
    } catch (_) {
      setState(() {
        _assetClothes = [];
        _selectedClothKey = null;
      });
    }
  }

  Future<void> _loadClothImageFromBytes(Uint8List bytes, String errorMessage) async {
    try {
      if (bytes.isEmpty) {
        setState(() {
          _clothImage = null;
          _assetStatusMessage = errorMessage;
        });
        return;
      }
      final ui.Codec codec = await ui.instantiateImageCodec(bytes);
      final ui.FrameInfo fi = await codec.getNextFrame();
      setState(() {
        _clothImage = fi.image;
        _assetStatusMessage = '';
      });
    } catch (_) {
      setState(() {
        _clothImage = null;
        _assetStatusMessage = errorMessage;
      });
    }
  }

  Future<void> _loadClothImageFromAsset(String assetPath) async {
    final ByteData data = await rootBundle.load(assetPath);
    await _loadClothImageFromBytes(data.buffer.asUint8List(), 'Selected clothing asset does not exist or is invalid.');
  }

  Future<void> _loadClothImageFromFile(String filePath) async {
    final bytes = await File(filePath).readAsBytes();
    await _loadClothImageFromBytes(bytes, 'Selected device image could not be loaded.');
  }

  Future<void> _loadClothByKey(String key) async {
    if (key.startsWith(_assetPrefix)) {
      await _loadClothImageFromAsset(key.substring(_assetPrefix.length));
      return;
    }
    if (key.startsWith(_filePrefix)) {
      await _loadClothImageFromFile(key.substring(_filePrefix.length));
    }
  }

  Future<void> _pickClothFromDevice() async {
    try {
      final picked = await _imagePicker.pickImage(source: ImageSource.gallery);
      if (picked == null) return;

      final path = picked.path;
      if (!_localClothes.contains(path)) {
        _localClothes = [path, ..._localClothes];
      }

      final key = '$_filePrefix$path';
      setState(() => _selectedClothKey = key);
      await _loadClothByKey(key);
    } catch (_) {}
  }

  Future<void> _processCameraImage(CameraImage image) async {
    _isProcessingImage = true;
    try {
      final inputImage = _inputImageFromCameraImage(image);
      if (inputImage == null) {
        _isProcessingImage = false;
        return;
      }

      final poses = await _poseDetector.processImage(inputImage);
      setState(() {
        _currentPose = poses.isNotEmpty ? poses.first : null;
      });
    } catch (e) {
      // Ignored for performance
    }
    _isProcessingImage = false;
  }

  InputImage? _inputImageFromCameraImage(CameraImage image) {
    if (_cameraController == null) return null;
    final camera = _cameraController!.description;
    final sensorOrientation = camera.sensorOrientation;
    InputImageRotation? rotation = InputImageRotationValue.fromRawValue(sensorOrientation);
    if (rotation == null) return null;

    final format = InputImageFormatValue.fromRawValue(image.format.raw);
    if (format == null || (Platform.isAndroid && format != InputImageFormat.nv21) || (Platform.isIOS && format != InputImageFormat.bgra8888)) {
      return null;
    }

    if (image.planes.isEmpty) return null;

    return InputImage.fromBytes(
      bytes: image.planes[0].bytes,
      metadata: InputImageMetadata(
        size: Size(image.width.toDouble(), image.height.toDouble()),
        rotation: rotation,
        format: format,
        bytesPerRow: image.planes[0].bytesPerRow,
      ),
    );
  }

  @override
  void dispose() {
    _poseDetector.close();
    _cameraController?.dispose();
    super.dispose();
  }

  @override
  Widget build(BuildContext context) {
    if (_isInitializing) {
      return Scaffold(
        backgroundColor: AppTheme.dark900,
        body: Center(child: CircularProgressIndicator(color: AppTheme.brand500)),
      );
    }

    if (_initError != null) {
      return Scaffold(
        backgroundColor: AppTheme.dark900,
        appBar: AppBar(title: const Text("Live AR Studio"), backgroundColor: Colors.transparent, elevation: 0),
        body: Center(
          child: Padding(
            padding: const EdgeInsets.all(24),
            child: GlassCard(
              child: Column(
                mainAxisSize: MainAxisSize.min,
                children: [
                  const Icon(Icons.error_outline, color: Colors.redAccent, size: 48),
                  const SizedBox(height: 16),
                  Text(_initError!, textAlign: TextAlign.center, style: const TextStyle(fontSize: 16, color: Colors.white)),
                  const SizedBox(height: 24),
                  BrandGlowButton(
                    text: 'Retry Initialization',
                    onPressed: () {
                      setState(() {
                        _isInitializing = true;
                        _initError = null;
                      });
                      _initLiveTryOn();
                    },
                  ),
                ],
              ),
            ),
          ),
        ),
      );
    }

    if (_cameraController == null || !_cameraController!.value.isInitialized) {
      return Scaffold(
        backgroundColor: AppTheme.dark900,
        body: Center(child: CircularProgressIndicator(color: AppTheme.brand500)),
      );
    }

    final previewSize = _cameraController!.value.previewSize!;

    return Scaffold(
      backgroundColor: Colors.black,
      body: Stack(
        fit: StackFit.expand,
        children: [
          // 1. Camera Feed with AR Overlay
          ClipRect(
            child: OverflowBox(
              alignment: Alignment.center,
              // Force the camera preview to scale correctly
              child: FittedBox(
                fit: BoxFit.cover,
                child: SizedBox(
                  width: previewSize.height, // Camera preview size is inverted
                  height: previewSize.width,
                  child: Stack(
                    children: [
                      CameraPreview(_cameraController!),
                      if (_currentPose != null && _clothImage != null)
                        CustomPaint(
                          painter: ClothPainter(
                            pose: _currentPose!,
                            clothImage: _clothImage!,
                            imageSize: Size(previewSize.width, previewSize.height),
                            isFrontCamera: _cameraController!.description.lensDirection == CameraLensDirection.front,
                          ),
                        ),
                    ],
                  ),
                ),
              ),
            ),
          ).animate().fadeIn(duration: 800.ms),

          // 2. Stylish Frame Overlay
          SafeArea(
            child: _buildStudioUI(),
          ),
        ],
      ),
    );
  }

  Widget _buildStudioUI() {
    return Column(
      children: [
        // Top Bar
        Padding(
          padding: const EdgeInsets.symmetric(horizontal: 16, vertical: 8),
          child: Row(
            mainAxisAlignment: MainAxisAlignment.spaceBetween,
            children: [
              Container(
                decoration: BoxDecoration(color: Colors.black45, borderRadius: BorderRadius.circular(12)),
                child: IconButton(
                  icon: const Icon(Icons.close, color: Colors.white),
                  onPressed: () => Navigator.pop(context),
                ),
              ),
              Container(
                padding: const EdgeInsets.symmetric(horizontal: 16, vertical: 8),
                decoration: BoxDecoration(
                  color: Colors.black45,
                  borderRadius: BorderRadius.circular(20),
                  border: Border.all(color: AppTheme.brand400.withOpacity(0.5)),
                ),
                child: const Row(
                  children: [
                    Icon(Icons.fiber_manual_record, color: Colors.redAccent, size: 14),
                    SizedBox(width: 6),
                    Text("LIVE AR", style: TextStyle(color: Colors.white, fontWeight: FontWeight.bold, letterSpacing: 1.2)),
                  ],
                ),
              ).animate(onPlay: (controller) => controller.repeat(reverse: true)).fade(begin: 0.5, end: 1.0, duration: 1.seconds),
              const SizedBox(width: 48), // Balance close button
            ],
          ),
        ),
        
        const Spacer(),

        // Bottom Clothing Selector
        Container(
          height: 160,
          decoration: BoxDecoration(
            gradient: LinearGradient(
              begin: Alignment.bottomCenter,
              end: Alignment.topCenter,
              colors: [Colors.black.withOpacity(0.9), Colors.transparent],
            ),
          ),
          child: Column(
            mainAxisAlignment: MainAxisAlignment.end,
            children: [
              Padding(
                padding: const EdgeInsets.symmetric(horizontal: 20, vertical: 8),
                child: Row(
                  mainAxisAlignment: MainAxisAlignment.spaceBetween,
                  children: [
                    const Text("Select Garment", style: TextStyle(color: Colors.white, fontWeight: FontWeight.bold, fontSize: 16)),
                    GestureDetector(
                      onTap: _pickClothFromDevice,
                      child: Row(
                        children: [
                          Icon(Icons.add_photo_alternate, color: AppTheme.brand400, size: 20),
                          const SizedBox(width: 4),
                          const Text("Upload", style: TextStyle(color: AppTheme.brand400, fontWeight: FontWeight.bold)),
                        ],
                      ),
                    ),
                  ],
                ),
              ),
              SizedBox(
                height: 90,
                child: ListView.builder(
                  scrollDirection: Axis.horizontal,
                  padding: const EdgeInsets.symmetric(horizontal: 16),
                  itemCount: _allClothKeys.length,
                  itemBuilder: (context, index) {
                    final key = _allClothKeys[index];
                    final isSelected = key == _selectedClothKey;
                    final isAsset = key.startsWith(_assetPrefix);
                    final path = key.substring(isAsset ? _assetPrefix.length : _filePrefix.length);

                    return GestureDetector(
                      onTap: () {
                        setState(() => _selectedClothKey = key);
                        _loadClothByKey(key);
                      },
                      child: Container(
                        margin: const EdgeInsets.only(right: 12, bottom: 10),
                        width: 70,
                        decoration: BoxDecoration(
                          borderRadius: BorderRadius.circular(16),
                          border: Border.all(
                            color: isSelected ? AppTheme.brand400 : Colors.white.withOpacity(0.2),
                            width: isSelected ? 3 : 1,
                          ),
                          boxShadow: isSelected ? [BoxShadow(color: AppTheme.brand500.withOpacity(0.4), blurRadius: 10)] : [],
                        ),
                        child: ClipRRect(
                          borderRadius: BorderRadius.circular(14),
                          child: Stack(
                            fit: StackFit.expand,
                            children: [
                              isAsset
                                  ? Image.asset(path, fit: BoxFit.cover)
                                  : Image.file(File(path), fit: BoxFit.cover),
                              if (!isAsset)
                                Container(
                                  color: Colors.black26,
                                  alignment: Alignment.topRight,
                                  child: const Padding(
                                    padding: EdgeInsets.all(4.0),
                                    child: Icon(Icons.cloud_upload, size: 12, color: Colors.white),
                                  ),
                                ),
                            ],
                          ),
                        ),
                      ).animate(target: isSelected ? 1 : 0).scale(end: const Offset(1.05, 1.05), duration: 200.ms),
                    );
                  },
                ),
              ),
            ],
          ),
        ),
      ],
    );
  }
}

class ClothPainter extends CustomPainter {
  final Pose pose;
  final ui.Image clothImage;
  final Size imageSize;
  final bool isFrontCamera;

  ClothPainter({
    required this.pose,
    required this.clothImage,
    required this.imageSize,
    required this.isFrontCamera,
  });

  @override
  void paint(Canvas canvas, Size size) {
    final leftShoulder = pose.landmarks[PoseLandmarkType.leftShoulder];
    final rightShoulder = pose.landmarks[PoseLandmarkType.rightShoulder];

    if (leftShoulder == null || rightShoulder == null) return;
    if (leftShoulder.likelihood < 0.5 || rightShoulder.likelihood < 0.5) return;

    // The ML Kit coordinates are relative to the raw camera image dimensions. 
    // We map them to the full screen canvas dimensions.
    double scaleX = size.width / (Platform.isIOS ? imageSize.width : imageSize.height);
    double scaleY = size.height / (Platform.isIOS ? imageSize.height : imageSize.width);

    double x1 = leftShoulder.x * scaleX;
    double y1 = leftShoulder.y * scaleY;

    double x2 = rightShoulder.x * scaleX;
    double y2 = rightShoulder.y * scaleY;

    if (isFrontCamera) {
      x1 = size.width - x1;
      x2 = size.width - x2;
    }

    double midX = (x1 + x2) / 2;
    double midY = (y1 + y2) / 2;
    double distance = (x2 - x1).abs();

    if (distance < 30) return;

    // Add neon glow behind cloth
    final glowPaint = Paint()
      ..color = AppTheme.brand500.withOpacity(0.15)
      ..maskFilter = const MaskFilter.blur(BlurStyle.normal, 20);
    
    double targetWidth = distance * 2.3; 
    double ratio = targetWidth / clothImage.width;
    double targetHeight = clothImage.height * ratio;

    double offsetY = targetHeight * 0.17;

    final Rect rect = Rect.fromCenter(
      center: Offset(midX, midY + (targetHeight / 2) - offsetY),
      width: targetWidth,
      height: targetHeight,
    );

    canvas.drawOval(rect.inflate(10), glowPaint);

    final paint = Paint()..filterQuality = FilterQuality.high;
    canvas.drawImageRect(
      clothImage,
      Rect.fromLTWH(0, 0, clothImage.width.toDouble(), clothImage.height.toDouble()),
      rect,
      paint,
    );
  }

  @override
  bool shouldRepaint(covariant CustomPainter oldDelegate) => true;
}
