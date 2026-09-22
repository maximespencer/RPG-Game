import 'package:flutter/material.dart';

/// Colors and dimensions from the heavy client's auth SCSS, scoped to auth.
abstract final class AuthVisuals {
  static const blue = Color(0xFF4361EE);
  static const lightBlue = Color(0xFFBEC5FF);
  static const purple = Color(0xFF7209B7);
  static const green = Color(0xFF43EEB2);
  static const pink = Color(0xFFF72585);
  static const gray = Color(0xFFADADAD);
  static const panel = Color(0x99141428);
  static const heading = TextStyle(
    fontFamily: 'monospace',
    fontSize: 28,
    fontWeight: FontWeight.w900,
    letterSpacing: 1,
    color: Colors.white,
    height: 1.4,
  );
  static const input = TextStyle(
    fontFamily: 'Roboto',
    fontSize: 18,
    color: Colors.white,
  );
  static const glow = [
    BoxShadow(color: blue, blurRadius: 5),
    BoxShadow(color: blue, blurRadius: 10),
    BoxShadow(color: blue, blurRadius: 20),
  ];

  static ThemeData theme(BuildContext context) {
    final base = Theme.of(context);
    final border = OutlineInputBorder(
      borderRadius: BorderRadius.circular(10),
      borderSide: const BorderSide(color: Color(0xFFAAAAAE), width: 1.5),
    );
    return base.copyWith(
      textTheme: base.textTheme.apply(
        fontFamily: 'monospace',
        bodyColor: Colors.white,
      ),
      colorScheme: base.colorScheme.copyWith(
        primary: blue,
        secondary: green,
        error: pink,
      ),
      inputDecorationTheme: InputDecorationTheme(
        filled: true,
        fillColor: const Color(0x14FFFFFF),
        isDense: true,
        contentPadding: const EdgeInsets.symmetric(
          horizontal: 20,
          vertical: 12,
        ),
        hintStyle: input.copyWith(color: const Color(0xFF85858A)),
        border: border,
        enabledBorder: border,
        disabledBorder: border,
        focusedBorder: border.copyWith(
          borderSide: const BorderSide(color: blue, width: 2),
        ),
        errorBorder: border.copyWith(borderSide: const BorderSide(color: pink)),
        errorMaxLines: 3,
        suffixIconColor: gray,
      ),
      iconButtonTheme: const IconButtonThemeData(
        style: ButtonStyle(
          iconSize: WidgetStatePropertyAll(20),
          foregroundColor: WidgetStatePropertyAll(gray),
        ),
      ),
      textButtonTheme: TextButtonThemeData(
        style: TextButton.styleFrom(
          foregroundColor: green,
          textStyle: const TextStyle(
            fontFamily: 'monospace',
            fontSize: 14,
            decoration: TextDecoration.underline,
          ),
        ),
      ),
    );
  }
}

class AuthSubmitButton extends StatelessWidget {
  const AuthSubmitButton({
    required this.buttonKey,
    required this.label,
    required this.onPressed,
    super.key,
  });
  final Key buttonKey;
  final String label;
  final VoidCallback? onPressed;

  @override
  Widget build(BuildContext context) => Center(
    child: Container(
      width: 250,
      decoration: BoxDecoration(
        borderRadius: BorderRadius.circular(8),
        boxShadow: onPressed == null ? null : AuthVisuals.glow,
      ),
      child: ElevatedButton(
        key: buttonKey,
        onPressed: onPressed,
        style: ElevatedButton.styleFrom(
          minimumSize: const Size(0, 50),
          elevation: 0,
          backgroundColor: const Color(0xFF1B2049),
          foregroundColor: AuthVisuals.lightBlue,
          disabledBackgroundColor: const Color(0x801B2049),
          disabledForegroundColor: const Color(0xFF686873),
          side: BorderSide(
            color: onPressed == null
                ? const Color(0xFF62626B)
                : AuthVisuals.blue,
            width: 2,
          ),
          textStyle: const TextStyle(
            fontFamily: 'monospace',
            fontSize: 16,
            fontWeight: FontWeight.bold,
          ),
        ),
        child: Text(label, textAlign: TextAlign.center),
      ),
    ),
  );
}

class AuthFieldLabel extends StatelessWidget {
  const AuthFieldLabel(this.label, {super.key});
  final String label;

  @override
  Widget build(BuildContext context) => Padding(
    padding: const EdgeInsets.only(bottom: 6),
    child: Text.rich(
      TextSpan(
        text: label,
        children: const [
          TextSpan(
            text: ' * obligatoire',
            style: TextStyle(color: AuthVisuals.pink, fontSize: 12),
          ),
        ],
      ),
      style: const TextStyle(
        color: AuthVisuals.gray,
        fontSize: 13,
        fontWeight: FontWeight.bold,
      ),
    ),
  );
}
